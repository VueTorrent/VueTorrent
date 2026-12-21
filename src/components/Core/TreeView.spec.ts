import { DOMWrapper, mount, VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import TreeView from './TreeView.vue'
import vuetify from '@/plugins/vuetify'

interface Item {
  id: string
  children?: Item[]
}

const roots: Item[] = [{ id: 'a', children: [{ id: 'a1' }, { id: 'a2' }] }, { id: 'b' }]

const VirtualScrollStub = defineComponent({
  name: 'VVirtualScroll',
  props: { items: { type: Array, default: () => [] } },
  setup(props, { slots, expose }) {
    expose({ scrollToIndex: vi.fn() })
    return () =>
      h(
        'div',
        props.items.map((item, index) => slots.default?.({ item, index }))
      )
  },
})

interface MountProps {
  roots?: Item[]
  expanded?: Set<string>
  selection?: ReadonlySet<string>
  fitContent?: boolean
  itemHeight?: number
  keyboard?: 'global' | 'local' | 'off'
  divided?: boolean
}

let mounted: VueWrapper[] = []

function mountTree(props: MountProps = {}): VueWrapper {
  const wrapper = mount(TreeView<Item>, {
    props: { roots, getKey: n => n.id, getChildren: n => n.children ?? [], itemHeight: 40, ...props },
    slots: {
      row: ({ node, depth, expanded, selected, cursor, toggle }) =>
        h('span', { class: 'content', 'data-id': node.id, 'data-depth': depth, 'data-expanded': expanded, 'data-selected': selected, 'data-cursor': cursor }, [
          h('button', {
            class: 'slot-toggle',
            onClick: (e: MouseEvent) => {
              e.stopPropagation()
              toggle()
            },
          }),
        ]),
    },
    global: { plugins: [vuetify], stubs: { VVirtualScroll: VirtualScrollStub } },
  })
  mounted.push(wrapper)
  return wrapper
}

function ids(wrapper: VueWrapper) {
  return wrapper.findAll('.content').map(el => el.attributes('data-id'))
}

function rowOf(wrapper: VueWrapper, id: string) {
  return new DOMWrapper(wrapper.find(`[data-id="${id}"]`).element.closest('.vt-tree-row'))
}

function lastEmitted(wrapper: VueWrapper, event: string) {
  const calls = wrapper.emitted(event) ?? []
  return calls[calls.length - 1]?.[0]
}

describe('TreeView.vue', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    )
  })

  afterEach(() => {
    mounted.forEach(wrapper => wrapper.unmount())
    mounted = []
    vi.unstubAllGlobals()
  })

  describe('rendering', () => {
    it('only shows the roots until nodes are expanded', () => {
      expect(ids(mountTree())).toEqual(['a', 'b'])
    })

    it('shows the children of expanded nodes in the order given, with their depth and slot state', () => {
      const wrapper = mountTree({
        expanded: new Set(['a']),
        roots: [{ id: 'a', children: [{ id: 'a2' }, { id: 'a1' }] }, { id: 'b' }],
      })

      expect(ids(wrapper)).toEqual(['a', 'a2', 'a1', 'b'])
      expect(wrapper.findAll('.content').map(el => el.attributes('data-depth'))).toEqual(['0', '1', '1', '0'])
      expect(wrapper.find('[data-id="a"]').attributes('data-expanded')).toBe('true')
      expect(wrapper.find('[data-id="b"]').attributes('data-expanded')).toBe('false')
    })

    it('indents rows by depth', () => {
      const wrapper = mountTree({ expanded: new Set(['a']) })
      const paddings = wrapper.findAll('.vt-tree-row').map(el => (el.element as HTMLElement).style.paddingLeft)

      expect(paddings[0]).toBe('0px')
      expect(paddings[1]).toMatch(/^(12|24)px$/)
      expect(paddings[2]).toBe(paddings[1])
      expect(paddings[3]).toBe('0px')
    })

    it('only draws a chevron for nodes with children', () => {
      const wrapper = mountTree({ expanded: new Set(['a']) })
      const icons = wrapper.findAll('.vt-tree-toggle').map(el => el.find('.v-icon').exists())
      expect(icons).toEqual([true, false, false, false])
      expect(wrapper.find('.vt-tree-toggle .mdi-chevron-up').exists()).toBe(true)
    })

    it('flags the selected rows', () => {
      const wrapper = mountTree({ expanded: new Set(['a']), selection: new Set(['a1']) })

      expect(wrapper.findAll('.vt-tree-row').map(el => el.classes('selected'))).toEqual([false, true, false, false])
      expect(wrapper.find('[data-id="a1"]').attributes('data-selected')).toBe('true')
      expect(wrapper.find('[data-id="a2"]').attributes('data-selected')).toBe('false')
    })

    it('does not mark the rows as divided by default', () => {
      expect(mountTree().findAll('.vt-tree-row.divided')).toHaveLength(0)
    })

    it('marks every row but the last as divided when asked to, following expansion changes', async () => {
      const wrapper = mountTree({ divided: true })
      function dividers() {
        return wrapper.findAll('.vt-tree-row').map(el => el.classes('divided'))
      }

      expect(dividers()).toEqual([true, false])

      await wrapper.find('.vt-tree-toggle').trigger('click')
      expect(dividers()).toEqual([true, true, true, false])
    })

    describe('fitContent', () => {
      function height(wrapper: VueWrapper) {
        return (wrapper.element as HTMLElement).style.height
      }

      it('is as tall as the visible rows and the padding', () => {
        expect(height(mountTree({ fitContent: true }))).toBe('96px')
      })

      it('grows with the rows that are expanded', () => {
        expect(height(mountTree({ fitContent: true, expanded: new Set(['a']) }))).toBe('176px')
      })

      it('follows the row height', () => {
        expect(height(mountTree({ fitContent: true, itemHeight: 56 }))).toBe('128px')
      })

      it('is not capped, so many rows give a tall tree', () => {
        const many = Array.from({ length: 100 }, (_, i) => ({ id: `r${i}` }))
        expect(height(mountTree({ roots: many, fitContent: true }))).toBe('4016px')
      })

      it('has no fixed height by default, so it fills its parent', () => {
        expect(height(mountTree())).toBe('')
        expect(height(mountTree({ fitContent: false }))).toBe('')
      })
    })
  })

  describe('expansion', () => {
    it('toggles from the chevron without selecting the row', async () => {
      const wrapper = mountTree()

      await wrapper.find('.vt-tree-toggle').trigger('click')
      expect(ids(wrapper)).toEqual(['a', 'a1', 'a2', 'b'])
      expect([...(lastEmitted(wrapper, 'update:expanded') as Set<string>)]).toEqual(['a'])
      expect(wrapper.emitted('select')).toBeUndefined()

      await wrapper.find('.vt-tree-toggle').trigger('click')
      expect(ids(wrapper)).toEqual(['a', 'b'])
      expect([...(lastEmitted(wrapper, 'update:expanded') as Set<string>)]).toEqual([])
    })

    it('selects the row when clicking the spacer of a leaf', async () => {
      const wrapper = mountTree()
      await wrapper.findAll('.vt-tree-toggle')[1].trigger('click')
      expect(wrapper.emitted('select')).toHaveLength(1)
    })

    it('hands a toggle callback to the row slot', async () => {
      const wrapper = mountTree()
      await wrapper.find('.slot-toggle').trigger('click')
      expect(ids(wrapper)).toEqual(['a', 'a1', 'a2', 'b'])
      expect(wrapper.emitted('select')).toBeUndefined()
    })

    it('follows the expanded prop and does not mutate it', async () => {
      const external = new Set<string>()
      const wrapper = mountTree({ expanded: external })

      await wrapper.find('.vt-tree-toggle').trigger('click')
      expect(external.size).toBe(0)

      await wrapper.setProps({ expanded: new Set() })
      expect(ids(wrapper)).toEqual(['a', 'b'])
      await wrapper.setProps({ expanded: new Set(['a']) })
      expect(ids(wrapper)).toEqual(['a', 'a1', 'a2', 'b'])
    })
  })

  describe('row events', () => {
    it('emits select, activate and rightClick with the node', async () => {
      const wrapper = mountTree()
      const row = wrapper.find('.vt-tree-row')

      await row.trigger('click')
      await row.trigger('dblclick')
      await row.trigger('contextmenu')

      expect(wrapper.emitted('select')?.[0]).toEqual([expect.any(MouseEvent), roots[0]])
      expect(wrapper.emitted('activate')?.[0]).toEqual([roots[0]])
      expect(wrapper.emitted('rightClick')?.[0]).toEqual([expect.any(MouseEvent), roots[0]])
    })

    it('marks rows as custom context menu targets', () => {
      expect(mountTree().find('.vt-tree-row').attributes('data-custom-context-menu')).toBeDefined()
    })

    it('moves the cursor to the clicked and right-clicked row', async () => {
      const wrapper = mountTree({ expanded: new Set(['a']) })

      await rowOf(wrapper, 'a2').trigger('click')
      expect(wrapper.find('[data-id="a2"]').attributes('data-cursor')).toBe('true')
      expect(wrapper.find('[data-id="a"]').attributes('data-cursor')).toBe('false')

      await rowOf(wrapper, 'b').trigger('contextmenu')
      expect(wrapper.find('[data-id="b"]').attributes('data-cursor')).toBe('true')
      expect(wrapper.find('[data-id="a2"]').attributes('data-cursor')).toBe('false')
    })
  })

  describe('keyboard', () => {
    it('starts at the first row when nothing was clicked', async () => {
      const wrapper = mountTree()
      await wrapper.trigger('keydown', { key: 'ArrowDown' })
      expect(lastEmitted(wrapper, 'navigate')).toBe('a')
    })

    it('starts from the last selected row when mounted with a selection', async () => {
      const wrapper = mountTree({ expanded: new Set(['a']), selection: new Set(['a2', 'a1']) })
      await wrapper.trigger('keydown', { key: 'ArrowDown' })
      expect(lastEmitted(wrapper, 'navigate')).toBe('a2')
    })

    it('starts over from the first row once the selection is cleared', async () => {
      const wrapper = mountTree({ expanded: new Set(['a']), selection: new Set(['a1']) })
      await wrapper.setProps({ selection: new Set() })

      await wrapper.trigger('keydown', { key: 'ArrowDown' })

      expect(lastEmitted(wrapper, 'navigate')).toBe('a')
    })

    it('moves the cursor from the clicked row and reports it', async () => {
      const wrapper = mountTree()
      await rowOf(wrapper, 'a').trigger('click')

      await wrapper.trigger('keydown', { key: 'ArrowDown' })

      expect(lastEmitted(wrapper, 'navigate')).toBe('b')
      expect(wrapper.find('[data-id="b"]').attributes('data-cursor')).toBe('true')
    })

    it('expands the current row on ArrowRight', async () => {
      const wrapper = mountTree()
      await rowOf(wrapper, 'a').trigger('click')

      await wrapper.trigger('keydown', { key: 'ArrowRight' })

      expect(ids(wrapper)).toEqual(['a', 'a1', 'a2', 'b'])
      expect([...(lastEmitted(wrapper, 'update:expanded') as Set<string>)]).toEqual(['a'])
    })

    it('collapses an expanded row on ArrowLeft and keeps the cursor on it', async () => {
      const wrapper = mountTree({ expanded: new Set(['a']) })
      await rowOf(wrapper, 'a').trigger('click')

      await wrapper.trigger('keydown', { key: 'ArrowLeft' })

      expect(ids(wrapper)).toEqual(['a', 'b'])
      expect(wrapper.emitted('navigate')).toBeUndefined()
    })

    it('collapses the parent and moves the cursor to it on ArrowLeft from a leaf', async () => {
      const wrapper = mountTree({ expanded: new Set(['a']) })
      await rowOf(wrapper, 'a1').trigger('click')

      await wrapper.trigger('keydown', { key: 'ArrowLeft' })

      expect(ids(wrapper)).toEqual(['a', 'b'])
      expect(lastEmitted(wrapper, 'navigate')).toBe('a')
      expect(wrapper.find('[data-id="a"]').attributes('data-cursor')).toBe('true')
    })

    it('does nothing on ArrowLeft from a collapsed root', async () => {
      const wrapper = mountTree()
      await rowOf(wrapper, 'b').trigger('click')

      await wrapper.trigger('keydown', { key: 'ArrowLeft' })

      expect(wrapper.emitted('update:expanded')).toBeUndefined()
      expect(wrapper.emitted('navigate')).toBeUndefined()
    })

    it('emits keyboardActivate on Space', async () => {
      const wrapper = mountTree()
      await rowOf(wrapper, 'a').trigger('click')
      await wrapper.trigger('keydown', { key: ' ' })
      expect(wrapper.emitted('keyboardActivate')).toHaveLength(1)
    })

    it('ignores the keyboard when it is off', async () => {
      const wrapper = mountTree({ keyboard: 'off' })
      await wrapper.trigger('keydown', { key: 'ArrowDown' })
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }))
      expect(wrapper.emitted('navigate')).toBeUndefined()
    })

    it('listens on the document only in global mode', async () => {
      const local = mountTree()
      const global = mountTree({ keyboard: 'global' })

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }))

      expect(local.emitted('navigate')).toBeUndefined()
      expect(lastEmitted(global, 'navigate')).toBe('a')

      await global.trigger('keydown', { key: 'ArrowDown' })
      expect(global.emitted('navigate')).toHaveLength(1)
    })

    it('stops listening to the document once unmounted', () => {
      const wrapper = mountTree({ keyboard: 'global' })
      wrapper.unmount()
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }))
      expect(wrapper.emitted('navigate')).toBeUndefined()
    })
  })
})
