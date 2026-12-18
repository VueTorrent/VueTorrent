import { describe, expect, it } from 'vitest'
import { buildFilePriorities, metadataToFileTreeSources, withFilePriority } from './torrentMetadata'
import { FilePriority } from '@/constants/qbit'
import { TorrentMetadata } from '@/types/qbit/models'

describe('metadataToFileTreeSources', () => {
  it('maps every file of a multi-file torrent with the normal priority', () => {
    const metadata: TorrentMetadata = {
      info: {
        name: 'root',
        files: [
          { path: 'root/a.txt', length: 10 },
          { path: 'root/dir/b.txt', length: 20 },
        ],
      },
    }

    expect(metadataToFileTreeSources(metadata)).toEqual([
      { index: 0, name: 'root/a.txt', size: 10, priority: FilePriority.NORMAL },
      { index: 1, name: 'root/dir/b.txt', size: 20, priority: FilePriority.NORMAL },
    ])
  })

  it('keeps the priority sent by the server, including the excluded one', () => {
    const metadata: TorrentMetadata = {
      info: {
        name: 'root',
        files: [
          { path: 'root/a.txt', length: 10, priority: FilePriority.DO_NOT_DOWNLOAD },
          { path: 'root/b.txt', length: 20, priority: FilePriority.HIGH },
          { path: 'root/c.txt', length: 30 },
        ],
      },
    }

    expect(metadataToFileTreeSources(metadata).map(file => file.priority)).toEqual([FilePriority.DO_NOT_DOWNLOAD, FilePriority.HIGH, FilePriority.NORMAL])
  })

  it('falls back to a single file named after the torrent', () => {
    expect(metadataToFileTreeSources({ info: { name: 'movie.mkv', length: 42 } })).toEqual([{ index: 0, name: 'movie.mkv', size: 42, priority: FilePriority.NORMAL }])
  })

  it('treats an empty file list like a missing one', () => {
    expect(metadataToFileTreeSources({ info: { name: 'movie.mkv', files: [] } })).toEqual([{ index: 0, name: 'movie.mkv', size: 0, priority: FilePriority.NORMAL }])
  })
})

describe('buildFilePriorities', () => {
  it('joins the priorities in index order', () => {
    const files = [
      { index: 2, name: 'c', size: 1, priority: FilePriority.MAXIMAL },
      { index: 0, name: 'a', size: 1, priority: FilePriority.NORMAL },
      { index: 1, name: 'b', size: 1, priority: FilePriority.DO_NOT_DOWNLOAD },
    ]

    expect(buildFilePriorities(files)).toBe(`${FilePriority.NORMAL},${FilePriority.DO_NOT_DOWNLOAD},${FilePriority.MAXIMAL}`)
  })

  it('returns an empty string without files', () => {
    expect(buildFilePriorities([])).toBe('')
  })
})

describe('withFilePriority', () => {
  const files = [
    { index: 0, name: 'a', size: 1, priority: FilePriority.NORMAL },
    { index: 1, name: 'b', size: 1, priority: FilePriority.NORMAL },
  ]

  it('returns a new array and leaves the input untouched', () => {
    const result = withFilePriority(files, [1], FilePriority.DO_NOT_DOWNLOAD)

    expect(result).not.toBe(files)
    expect(result.map(file => file.priority)).toEqual([FilePriority.NORMAL, FilePriority.DO_NOT_DOWNLOAD])
    expect(files[1].priority).toBe(FilePriority.NORMAL)
  })

  it('keeps unchanged files by reference', () => {
    expect(withFilePriority(files, [1], FilePriority.HIGH)[0]).toBe(files[0])
  })
})
