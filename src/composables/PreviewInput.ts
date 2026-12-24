import { markRaw, reactive, shallowReactive } from 'vue'
import { useFileTree, useFileTreeMenu, UseFileTreeReturn } from './FileTree'
import { withFilePriority } from '@/helpers'
import { AddTorrentParams, TorrentMetadata } from '@/types/qbit/models'
import { AddTorrentOptions, FileTreeSource, RightClickMenuEntryType } from '@/types/vuetorrent'

export type TorrentPreviewStatus = 'fetching' | 'ready' | 'error'

export interface TorrentPreviewSettings {
  options: AddTorrentOptions
  params: AddTorrentParams
  savePathEdited: boolean
}

interface TorrentPreviewInputBase extends TorrentPreviewSettings {
  id: number
  metadata?: TorrentMetadata
  files: FileTreeSource[]
  tree: UseFileTreeReturn
  menuData: () => RightClickMenuEntryType[]
  status: TorrentPreviewStatus
  error?: string
  /** Incremented to abandon the running fetch. */
  run: number
  /** The metadata request in flight. */
  request?: Promise<TorrentMetadata | undefined>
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

let nextId = 0

function createBaseInput(settings: TorrentPreviewSettings) {
  const state = shallowReactive<Omit<TorrentPreviewInputBase, 'tree' | 'menuData'>>({
    id: nextId++,
    metadata: undefined,
    files: [],
    status: 'fetching',
    error: undefined,
    run: 0,
    request: undefined,
    options: reactive(settings.options),
    params: reactive(settings.params),
    savePathEdited: settings.savePathEdited,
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

export function createLinkInput(source: string, settings: TorrentPreviewSettings): TorrentPreviewLinkInput {
  return Object.assign(createBaseInput(settings), { type: 'link' as const, source })
}

export function createFileInput(torrentFile: File, settings: TorrentPreviewSettings): TorrentPreviewFileInput {
  return Object.assign(createBaseInput(settings), { type: 'file' as const, torrentFile })
}
