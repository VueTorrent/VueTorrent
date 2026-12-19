import { markRaw, shallowReactive } from 'vue'
import { useFileTree, useFileTreeMenu, UseFileTreeReturn } from './FileTree'
import { withFilePriority } from '@/helpers'
import { TorrentMetadata } from '@/types/qbit/models'
import { FileTreeSource, RightClickMenuEntryType } from '@/types/vuetorrent'

export type TorrentPreviewStatus = 'idle' | 'fetching' | 'ready' | 'error'

interface TorrentPreviewInputBase {
  metadata?: TorrentMetadata
  files: FileTreeSource[]
  tree: UseFileTreeReturn
  menuData: () => RightClickMenuEntryType[]
  status: TorrentPreviewStatus
  submitted: boolean
}

export interface TorrentPreviewLinkInput extends TorrentPreviewInputBase {
  type: 'link'
  /** Magnet link, torrent hash or HTTP URL. */
  source: string
}

export interface TorrentPreviewFileInput extends TorrentPreviewInputBase {
  type: 'file'
  torrentFile: File
}

export type TorrentPreviewInput = TorrentPreviewLinkInput | TorrentPreviewFileInput

function createBaseInput() {
  const state = shallowReactive<Pick<TorrentPreviewInputBase, 'metadata' | 'files' | 'status' | 'submitted'>>({
    files: [],
    status: 'idle',
    submitted: false,
  })

  const tree = markRaw(
    useFileTree(() => state.files, {
      onSetPriority: (ids, priority) => {
        state.files = withFilePriority(state.files, ids, priority)
      },
    })
  )
  const { priorityEntries, expansionEntries } = useFileTreeMenu(tree)

  return Object.assign(state, { tree, menuData: () => [...priorityEntries.value, ...expansionEntries.value] })
}

export function createLinkInput(source: string): TorrentPreviewLinkInput {
  return Object.assign(createBaseInput(), { type: 'link' as const, source })
}

export function createFileInput(torrentFile: File): TorrentPreviewFileInput {
  return Object.assign(createBaseInput(), { type: 'file' as const, torrentFile })
}
