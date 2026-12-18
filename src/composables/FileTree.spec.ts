import { describe, expect, it, vi } from 'vitest'
import { nextTick, shallowRef } from 'vue'
import { useFileTree } from './FileTree'
import { FilePriority } from '@/constants/qbit'
import { FileTreeSource } from '@/types/vuetorrent'

function makeFiles(): FileTreeSource[] {
  return [
    { index: 0, name: 'root/a.txt', size: 10, priority: FilePriority.NORMAL },
    { index: 1, name: 'root/sub/b.txt', size: 20, priority: FilePriority.DO_NOT_DOWNLOAD },
    { index: 2, name: 'root/sub/c.txt', size: 30, priority: FilePriority.HIGH },
  ]
}

async function setup(files = makeFiles()) {
  const source = shallowRef(files)
  const onSetPriority = vi.fn()
  const tree = useFileTree(source, { onSetPriority })
  await nextTick()
  return { tree, onSetPriority, source }
}

function key(k: string) {
  return { key: k, preventDefault: vi.fn(), stopPropagation: vi.fn() } as unknown as KeyboardEvent
}

describe('useFileTree', () => {
  it('only shows the first level until nodes are expanded', async () => {
    const { tree } = await setup()
    expect(tree.flatTree.value.map(node => node.fullName)).toEqual(['', 'root'])

    tree.expandAll()
    await nextTick()
    expect(tree.flatTree.value.map(node => node.fullName)).toEqual(['', 'root', 'root/sub', 'root/sub/b.txt', 'root/sub/c.txt', 'root/a.txt'])

    tree.collapseAll()
    await nextTick()
    expect(tree.flatTree.value).toHaveLength(2)
  })

  it('exposes the unfiltered source files, following later updates', async () => {
    const { tree, source } = await setup()
    tree.filter.value = 'b.txt'
    await nextTick()
    expect(tree.getFiles()).toHaveLength(3)

    source.value = makeFiles().slice(0, 1)
    expect(tree.getFiles()).toHaveLength(1)
  })

  it('filters files by name', async () => {
    const { tree } = await setup()
    tree.filter.value = 'b.txt'
    await nextTick()
    expect(tree.filteredFiles.value.map(file => file.index)).toEqual([1])
  })

  it('selects a single node, then toggles with the command key', async () => {
    const { tree } = await setup()
    tree.expandAll()
    await nextTick()
    const [, root, sub] = tree.flatTree.value

    tree.select({ ctrlKey: false, metaKey: false }, root)
    expect([...tree.internalSelection.value]).toEqual(['root'])

    tree.select({ ctrlKey: true, metaKey: false }, sub)
    expect([...tree.internalSelection.value]).toEqual(['root', 'root/sub'])
    expect(tree.lastSelected.value).toBe('root/sub')

    tree.select({ ctrlKey: true, metaKey: false }, sub)
    expect([...tree.internalSelection.value]).toEqual(['root'])
  })

  it('resolves selected ids from folders without duplicates', async () => {
    const { tree } = await setup()
    tree.expandAll()
    await nextTick()
    const [, root, sub] = tree.flatTree.value

    tree.select({ ctrlKey: false, metaKey: false }, root)
    tree.select({ ctrlKey: true, metaKey: false }, sub)
    expect(tree.selectedIds.value.toSorted()).toEqual([0, 1, 2])
  })

  it('toggles selection through the priority hook', async () => {
    const { tree, onSetPriority } = await setup()
    tree.expandAll()
    await nextTick()
    const [, root, sub] = tree.flatTree.value

    await tree.toggleSelection(root)
    expect(onSetPriority).toHaveBeenLastCalledWith([0, 1, 2], FilePriority.DO_NOT_DOWNLOAD)

    const unwanted = tree.flatTree.value.find(node => node.fullName === 'root/sub/b.txt')!
    await tree.toggleSelection(unwanted)
    expect(onSetPriority).toHaveBeenLastCalledWith([1], FilePriority.NORMAL)

    await tree.toggleSelection(sub)
    expect(onSetPriority).toHaveBeenLastCalledWith([1, 2], FilePriority.DO_NOT_DOWNLOAD)
  })

  it('inverts the priority of the selected files', async () => {
    const { tree, onSetPriority } = await setup()
    tree.expandAll()
    await nextTick()
    tree.select({ ctrlKey: false, metaKey: false }, tree.flatTree.value[1])

    await tree.invertPriority()
    expect(onSetPriority).toHaveBeenCalledWith([1], FilePriority.NORMAL)
    expect(onSetPriority).toHaveBeenCalledWith([0, 2], FilePriority.DO_NOT_DOWNLOAD)
  })

  it('opens and closes folders and moves the selection to the parent on close', async () => {
    const { tree } = await setup()
    const event = { stopPropagation: vi.fn() } as unknown as Event
    tree.openNode(event, tree.tree.value.children[0])
    await nextTick()
    expect(tree.openedItems.value.has('root')).toBe(true)

    tree.expandAll()
    await nextTick()
    const file = tree.flatTree.value.find(node => node.fullName === 'root/sub/b.txt')!
    tree.select({ ctrlKey: false, metaKey: false }, file)
    tree.closeNode(event, file)
    expect(tree.openedItems.value.has('root/sub')).toBe(false)
    expect(tree.lastSelected.value).toBe('root/sub')
  })

  it('moves the cursor with the keyboard', async () => {
    const { tree } = await setup()
    tree.expandAll()
    await nextTick()
    tree.select({ ctrlKey: false, metaKey: false }, tree.flatTree.value[0])

    expect(tree.handleKeyboard(key('ArrowDown'))).toEqual({ handled: true, cursor: 1, moved: true })
    expect(tree.lastSelected.value).toBe('root')
    expect(tree.handleKeyboard(key('PageDown'))).toEqual({ handled: true, cursor: 5, moved: true })
    expect(tree.handleKeyboard(key('ArrowDown'))).toEqual({ handled: true, cursor: 5, moved: false })
    expect(tree.handleKeyboard(key('PageUp'))).toEqual({ handled: true, cursor: 0, moved: true })
    expect(tree.handleKeyboard(key('a'))).toEqual({ handled: false })
  })

  it('does not fail on keyboard navigation without a current node', async () => {
    const { tree } = await setup()
    expect(tree.handleKeyboard(key('ArrowLeft'))).toMatchObject({ handled: true, moved: false })
    expect(tree.handleKeyboard(key('ArrowRight'))).toMatchObject({ handled: true, moved: false })
  })

  it('resets its state', async () => {
    const { tree } = await setup()
    tree.expandAll()
    tree.filter.value = 'a'
    tree.select({ ctrlKey: false, metaKey: false }, tree.flatTree.value[0])
    tree.rightClickProperties.isVisible = true

    tree.reset()
    expect(tree.filter.value).toBe('')
    expect(tree.internalSelection.value.size).toBe(0)
    expect([...tree.openedItems.value]).toEqual([''])
    expect(tree.rightClickProperties.isVisible).toBe(false)
  })
})
