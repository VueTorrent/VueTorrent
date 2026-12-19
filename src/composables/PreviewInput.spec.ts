import { describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createFileInput, createLinkInput } from './PreviewInput'
import { FilePriority } from '@/constants/qbit'
import { FileTreeSource } from '@/types/vuetorrent'

vi.mock('./i18n', () => ({ useI18nUtils: () => ({ t: (key: string) => key }) }))

const MAGNET = 'magnet:?xt=urn:btih:' + 'a'.repeat(40)

const files: FileTreeSource[] = [
  { index: 0, name: 'Show/ep1.mkv', size: 100, priority: FilePriority.NORMAL },
  { index: 1, name: 'Show/ep2.mkv', size: 200, priority: FilePriority.NORMAL },
]

describe('createLinkInput', () => {
  it('starts idle, with its link and without a file', () => {
    const input = createLinkInput(MAGNET)

    expect(input.type).toBe('link')
    expect(input.source).toBe(MAGNET)
    expect(input).not.toHaveProperty('torrentFile')
    expect(input.status).toBe('idle')
    expect(input.submitted).toBe(false)
    expect(input.metadata).toBeUndefined()
    expect(input.files).toEqual([])
  })
})

describe('createFileInput', () => {
  it('starts idle, with its file and without a source', () => {
    const file = new File(['x'], 'sample.torrent')
    const input = createFileInput(file)

    expect(input.type).toBe('file')
    expect(input.torrentFile).toBe(file)
    expect(input).not.toHaveProperty('source')
    expect(input.status).toBe('idle')
    expect(input.submitted).toBe(false)
    expect(input.files).toEqual([])
  })
})

describe.each([
  ['link', () => createLinkInput(MAGNET)],
  ['file', () => createFileInput(new File(['x'], 'sample.torrent'))],
])('the tree of a %s input', (_, create) => {
  it('shows the files of the input', async () => {
    const input = create()
    input.files = files
    await nextTick()

    expect(input.tree.filteredFiles.value.map(file => file.name)).toEqual(['Show/ep1.mkv', 'Show/ep2.mkv'])
    expect(input.tree.getFiles()).toBe(files)
  })

  it('writes the priorities chosen in the tree back to the input, without touching the given files', async () => {
    const input = create()
    input.files = files
    await nextTick()

    await input.tree.setPriority([1], FilePriority.DO_NOT_DOWNLOAD)

    expect(input.files.map(file => file.priority)).toEqual([FilePriority.NORMAL, FilePriority.DO_NOT_DOWNLOAD])
    expect(files[1].priority).toBe(FilePriority.NORMAL)
  })

  it('is independent from the tree of another input', async () => {
    const first = create()
    const second = create()
    first.files = files
    second.files = files
    await nextTick()

    await first.tree.setPriority([0], FilePriority.HIGH)

    expect(first.files[0].priority).toBe(FilePriority.HIGH)
    expect(second.files[0].priority).toBe(FilePriority.NORMAL)
    expect(first.tree).not.toBe(second.tree)
  })

  it('offers the priority and expansion entries in its menu', () => {
    const entries = create().menuData()

    expect(entries.length).toBeGreaterThanOrEqual(4)
    expect(entries.some(entry => entry.children?.length === 4)).toBe(true)
    expect(entries.map(entry => entry.text)).toEqual(expect.arrayContaining(['Collapse All', 'Expand All']))
  })
})
