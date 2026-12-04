import { DirectoryContentMode } from '@/constants/qbit'
import { basename } from '@/helpers'
import qbit from '@/services/qbit'

interface BaseFsEntry {
  /** name of the file system entry, without parent path */
  name: string
}

export interface FsDirEntry extends BaseFsEntry {
  type: 'dir'
}

export interface FsFileEntry extends BaseFsEntry {
  type: 'file'
}

export type FsEntry = FsFileEntry | FsDirEntry

export function isFileEntry(entry: FsEntry): entry is FsFileEntry {
  return entry.type === 'file'
}

export function isDirEntry(entry: FsEntry): entry is FsDirEntry {
  return entry.type === 'dir'
}

function synthesizeEntries(paths: string[] | null, type: FsEntry['type']): FsEntry[] | null {
  if (paths === null) return null
  return paths.map(path => ({ name: basename(path), type }))
}

/** Lists the contents of a server directory. Uses one or two `getDirectoryContent` calls. */
export async function fetchDirectoryContent(dirPath: string, mode: DirectoryContentMode): Promise<FsEntry[] | null> {
  switch (mode) {
    case DirectoryContentMode.ONLY_DIRECTORIES: {
      const dirs = await qbit.getDirectoryContent(dirPath, DirectoryContentMode.ONLY_DIRECTORIES)
      return synthesizeEntries(dirs, 'dir')
    }
    case DirectoryContentMode.ONLY_FILES: {
      const files = await qbit.getDirectoryContent(dirPath, DirectoryContentMode.ONLY_FILES)
      return synthesizeEntries(files, 'file')
    }
    case DirectoryContentMode.ALL: {
      const [dirs, files] = await Promise.all([
        qbit.getDirectoryContent(dirPath, DirectoryContentMode.ONLY_DIRECTORIES),
        qbit.getDirectoryContent(dirPath, DirectoryContentMode.ONLY_FILES),
      ])
      const dirEntries = synthesizeEntries(dirs, 'dir')
      const fileEntries = synthesizeEntries(files, 'file')
      if (dirEntries === null || fileEntries === null) return null
      return [...dirEntries, ...fileEntries]
    }
  }
}
