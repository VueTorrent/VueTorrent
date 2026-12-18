import { FilePriority } from '@/constants/qbit'
import { TorrentMetadata } from '@/types/qbit/models'
import { FileTreeSource } from '@/types/vuetorrent'

export function metadataToFileTreeSources(metadata: TorrentMetadata): FileTreeSource[] {
  if (metadata.info.files && metadata.info.files.length > 0) {
    return metadata.info.files.map((file, index) => ({
      index,
      name: file.path,
      size: file.length,
      priority: file.priority ?? FilePriority.NORMAL,
    }))
  }

  return [
    {
      index: 0,
      name: metadata.info.name,
      size: metadata.info.length ?? 0,
      priority: FilePriority.NORMAL,
    },
  ]
}

/** Builds the index-aligned `filePriorities` value expected by `torrents/add`. */
export function buildFilePriorities(files: FileTreeSource[]): string {
  return [...files]
    .sort((a, b) => a.index - b.index)
    .map(file => file.priority)
    .join(',')
}

/** Returns a copy of `files` where the given indexes have the new priority. */
export function withFilePriority(files: FileTreeSource[], ids: number[], priority: FilePriority): FileTreeSource[] {
  const idSet = new Set(ids)
  return files.map(file => (idSet.has(file.index) ? { ...file, priority } : file))
}
