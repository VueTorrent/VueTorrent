import { describe, expect, it, vi } from 'vitest'
import { shallowRef } from 'vue'
import { useTreeViewKeyboardNavigation } from './TreeViewKeyboardNavigation'
import type { TreeRow } from '@/types/vuetorrent'

function row(key: string, expandable = false, expanded = false): TreeRow<string> {
  return { node: key, key, depth: 0, expandable, expanded }
}

function key(k: string) {
  return { key: k, preventDefault: vi.fn() } as unknown as KeyboardEvent
}

function setup(rows: TreeRow<string>[], cursorKey = rows[0]?.key ?? '') {
  const rowsRef = shallowRef(rows)
  const cursor = shallowRef(cursorKey)
  const options = { expand: vi.fn(), collapse: vi.fn(), activate: vi.fn(), onNavigate: vi.fn() }
  const { handle } = useTreeViewKeyboardNavigation(rowsRef, cursor, options)
  return { rowsRef, cursor, options, handle }
}

function many() {
  return Array.from({ length: 8 }, (_, i) => row(`r${i}`))
}

describe('useTreeViewKeyboardNavigation', () => {
  it('ignores unknown keys and empty lists', () => {
    expect(setup(many()).handle(key('a'))).toEqual({ handled: false })
    expect(setup([]).handle(key('ArrowDown'))).toEqual({ handled: false })
  })

  it('moves the cursor with arrows and pages, clamped to the bounds', () => {
    const { handle, cursor, options } = setup(many())

    expect(handle(key('ArrowUp'))).toEqual({ handled: true, cursor: 0, moved: false })
    expect(handle(key('ArrowDown'))).toEqual({ handled: true, cursor: 1, moved: true })
    expect(cursor.value).toBe('r1')
    expect(options.onNavigate).toHaveBeenLastCalledWith('r1')
    expect(handle(key('PageDown'))).toEqual({ handled: true, cursor: 6, moved: true })
    expect(handle(key('PageDown'))).toEqual({ handled: true, cursor: 7, moved: true })
    expect(handle(key('ArrowDown'))).toEqual({ handled: true, cursor: 7, moved: false })
    expect(handle(key('PageUp'))).toEqual({ handled: true, cursor: 2, moved: true })
    expect(handle(key('PageUp'))).toEqual({ handled: true, cursor: 0, moved: true })
  })

  it('prevents the default action of handled keys only', () => {
    const { handle } = setup(many())
    const handledPrevent = vi.fn()
    const ignoredPrevent = vi.fn()
    handle({ key: 'ArrowDown', preventDefault: handledPrevent } as unknown as KeyboardEvent)
    handle({ key: 'a', preventDefault: ignoredPrevent } as unknown as KeyboardEvent)
    expect(handledPrevent).toHaveBeenCalled()
    expect(ignoredPrevent).not.toHaveBeenCalled()
  })

  it('expands only collapsed expandable rows on ArrowRight', () => {
    const rows = [row('leaf'), row('closed', true), row('open', true, true)]
    const { handle, options, cursor } = setup(rows)

    handle(key('ArrowRight'))
    cursor.value = 'closed'
    handle(key('ArrowRight'))
    cursor.value = 'open'
    handle(key('ArrowRight'))

    expect(options.expand).toHaveBeenCalledTimes(1)
    expect(options.expand).toHaveBeenCalledWith(rows[1], expect.anything())
  })

  it('delegates ArrowLeft to collapse and re-reads the cursor afterwards', () => {
    const rows = [row('dir', true, true), row('child')]
    const { handle, options, cursor, rowsRef } = setup(rows, 'child')
    options.collapse.mockImplementation(() => {
      cursor.value = 'dir'
      rowsRef.value = [row('dir', true)]
    })

    expect(handle(key('ArrowLeft'))).toEqual({ handled: true, cursor: 0, moved: true })
    expect(options.collapse).toHaveBeenCalledWith(rows[1], expect.anything())
  })

  it('calls activate on Space', () => {
    const { handle, options } = setup(many())
    expect(handle(key(' '))).toEqual({ handled: true, cursor: 0, moved: false })
    expect(options.activate).toHaveBeenCalledTimes(1)
  })

  it.each(['button', 'a', 'input', 'textarea', 'select'])('leaves Space to a focused %s inside a row', tag => {
    const { handle, options } = setup(many())
    const element = document.createElement(tag)
    if (tag === 'a') element.setAttribute('href', '#')
    const preventDefault = vi.fn()

    expect(handle({ key: ' ', target: element, preventDefault } as unknown as KeyboardEvent)).toEqual({ handled: false })
    expect(preventDefault).not.toHaveBeenCalled()
    expect(options.activate).not.toHaveBeenCalled()
  })

  it('leaves Space to an element inside a button', () => {
    const { handle } = setup(many())
    const button = document.createElement('button')
    const icon = document.createElement('i')
    button.append(icon)

    expect(handle({ key: ' ', target: icon, preventDefault: vi.fn() } as unknown as KeyboardEvent)).toEqual({ handled: false })
  })

  it('still handles Space from a non-interactive element and arrows from a button', () => {
    const { handle, options } = setup(many())
    const row = document.createElement('div')
    const button = document.createElement('button')

    expect(handle({ key: ' ', target: row, preventDefault: vi.fn() } as unknown as KeyboardEvent)).toEqual({ handled: true, cursor: 0, moved: false })
    expect(options.activate).toHaveBeenCalledTimes(1)
    expect(handle({ key: 'ArrowDown', target: button, preventDefault: vi.fn() } as unknown as KeyboardEvent)).toEqual({ handled: true, cursor: 1, moved: true })
  })

  it('does not fail without a current row', () => {
    const { handle, options } = setup(many(), 'missing')
    expect(handle(key('ArrowLeft'))).toMatchObject({ handled: true, moved: false })
    expect(handle(key('ArrowRight'))).toMatchObject({ handled: true, moved: false })
    expect(options.collapse).not.toHaveBeenCalled()
    expect(options.expand).not.toHaveBeenCalled()
  })
})
