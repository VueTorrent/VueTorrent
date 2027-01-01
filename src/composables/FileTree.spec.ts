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

  it('lists folders before files, each in natural name order, at every level', async () => {
    const { tree } = await setup([
      { index: 0, name: 'z.txt', size: 1, priority: FilePriority.NORMAL },
      { index: 1, name: 'dir/file 10.txt', size: 1, priority: FilePriority.NORMAL },
      { index: 2, name: 'dir/file 2.txt', size: 1, priority: FilePriority.NORMAL },
      { index: 3, name: 'dir/zsub/x.txt', size: 1, priority: FilePriority.NORMAL },
      { index: 4, name: 'dir/asub/y.txt', size: 1, priority: FilePriority.NORMAL },
      { index: 5, name: 'a.txt', size: 1, priority: FilePriority.NORMAL },
      { index: 6, name: 'bdir/n.txt', size: 1, priority: FilePriority.NORMAL },
    ])
    tree.expandAll()
    await nextTick()

    expect(tree.flatTree.value.map(node => node.fullName)).toEqual([
      '',
      'bdir',
      'bdir/n.txt',
      'dir',
      'dir/asub',
      'dir/asub/y.txt',
      'dir/zsub',
      'dir/zsub/x.txt',
      'dir/file 2.txt',
      'dir/file 10.txt',
      'a.txt',
      'z.txt',
    ])
  })

  it('builds the same tree for backslash-separated paths', async () => {
    const { tree } = await setup([
      { index: 0, name: 'root\\sub\\b.txt', size: 20, priority: FilePriority.NORMAL },
      { index: 1, name: 'root\\a.txt', size: 10, priority: FilePriority.NORMAL },
      { index: 2, name: 'root/sub\\c.txt', size: 30, priority: FilePriority.NORMAL },
    ])
    tree.expandAll()
    await nextTick()

    expect(tree.flatTree.value.map(node => `${node.type}:${node.name}`)).toEqual(['folder:(root)', 'folder:root', 'folder:sub', 'file:b.txt', 'file:c.txt', 'file:a.txt'])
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
    const [ids, priority] = onSetPriority.mock.lastCall!
    expect([...(ids as number[])].sort()).toEqual([0, 1, 2])
    expect(priority).toBe(FilePriority.DO_NOT_DOWNLOAD)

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

  it('replaces the selection with a single key', async () => {
    const { tree } = await setup()
    tree.select({ ctrlKey: true, metaKey: false }, tree.flatTree.value[0])
    tree.selectOnly('root')
    expect([...tree.internalSelection.value]).toEqual(['root'])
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

describe('useFileTree download status filter', () => {
  const files: FileTreeSource[] = [
    { index: 0, name: 'done.bin', size: 10, priority: FilePriority.NORMAL, progress: 1 },
    { index: 1, name: 'half.bin', size: 10, priority: FilePriority.NORMAL, progress: 0.5 },
    { index: 2, name: 'none.bin', size: 10, priority: FilePriority.NORMAL, progress: 0 },
    { index: 3, name: 'unknown.bin', size: 10, priority: FilePriority.NORMAL },
  ]

  it('shows every file when no download status is selected', async () => {
    const { tree } = await setup(files)
    expect(tree.filteredFiles.value.map(file => file.name)).toEqual(['done.bin', 'half.bin', 'none.bin', 'unknown.bin'])
  })

  it('keeps only completed files', async () => {
    const { tree } = await setup(files)
    tree.downloadStatusFilter.value = 'completed'
    await nextTick()
    expect(tree.filteredFiles.value.map(file => file.name)).toEqual(['done.bin'])
  })

  it('keeps only partially downloaded files', async () => {
    const { tree } = await setup(files)
    tree.downloadStatusFilter.value = 'partial'
    await nextTick()
    expect(tree.filteredFiles.value.map(file => file.name)).toEqual(['half.bin'])
  })

  it('treats files without progress as not downloaded', async () => {
    const { tree } = await setup(files)
    tree.downloadStatusFilter.value = 'notDownloaded'
    await nextTick()
    expect(tree.filteredFiles.value.map(file => file.name)).toEqual(['none.bin', 'unknown.bin'])
  })

  it('combines the download status with the name filter and clears it on reset', async () => {
    const { tree } = await setup(files)
    tree.downloadStatusFilter.value = 'notDownloaded'
    tree.filter.value = 'none'
    await nextTick()
    expect(tree.filteredFiles.value.map(file => file.name)).toEqual(['none.bin'])

    tree.reset()
    await nextTick()
    expect(tree.downloadStatusFilter.value).toBe('all')
    expect(tree.filteredFiles.value).toHaveLength(4)
  })
})
