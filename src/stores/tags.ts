import { useSorted } from '@vueuse/core'
import { acceptHMRUpdate, defineStore, storeToRefs } from 'pinia'
import { computed, shallowRef, triggerRef } from 'vue'
import { useChipColorStore } from './chipColors'
import { useTorrentStore } from './torrents'
import { useVueTorrentStore } from './vuetorrent'
import { comparators, reuseIfSameRecord } from '@/helpers'
import qbit from '@/services/qbit'

export const useTagStore = defineStore('tags', () => {
  const _tags = shallowRef<Set<string>>(new Set())
  const tags = useSorted(() => Array.from(_tags.value.values()), comparators.text.asc)

  const { torrents } = storeToRefs(useTorrentStore())
  const chipColorStore = useChipColorStore()

  const torrentsByTag = computed<Record<string, number>>(previous =>
    reuseIfSameRecord(
      previous,
      torrents.value.reduce(
        (acc, torrent) => {
          if (!torrent.tags.length) {
            acc[''] = (acc[''] ?? 0) + 1
            return acc
          }
          torrent.tags.forEach(tag => {
            if (!acc[tag]) {
              acc[tag] = 0
            }
            acc[tag] += 1
          })
          return acc
        },
        {} as Record<string, number>
      )
    )
  )
  const unusedTags = computed(() => {
    const usedTags = Object.keys(torrentsByTag.value)
    return tags.value.filter(tag => !usedTags.includes(tag))
  })

  function syncFromMaindata(fullUpdate: boolean, values: string[], removed?: string[]) {
    if (fullUpdate) {
      _tags.value = new Set(values)
      return
    }

    if (values.length === 0 && !removed?.length) return

    values.forEach(tag => _tags.value.add(tag))
    removed?.forEach(tag => _tags.value.delete(tag))
    triggerRef(_tags)
  }

  async function createTags(tags: string[]) {
    await qbit.createTag(tags)
  }

  async function editTag(oldTag: string, newTag: string) {
    // qBittorrent trims tag names.
    newTag = newTag.trim()
    if (!newTag || oldTag === newTag) return

    // Create new tag
    await qbit.createTag([newTag])

    // Get list of torrents in old tag and move them to new tag
    const torrents = await qbit.getTorrents({ tag: oldTag })
    if (torrents.length > 0) {
      await qbit.addTorrentTag(
        torrents.map(torrent => torrent.hash),
        [newTag]
      )
    }

    // Delete old tag
    await qbit.deleteTags([oldTag])
    chipColorStore.renameColor('tag', oldTag, newTag)
    useVueTorrentStore().renameTagFavourite(oldTag, newTag)
  }

  async function deleteTags(tags: string[]) {
    await qbit.deleteTags(tags)
    chipColorStore.removeColors('tag', tags)
    useVueTorrentStore().removeTagFavourites(tags)
  }

  async function deleteUnusedTags() {
    await deleteTags(unusedTags.value)
  }

  return {
    tags,
    torrentsByTag,
    unusedTags,
    syncFromMaindata,
    createTags,
    editTag,
    deleteTags,
    deleteUnusedTags,
    $reset: () => {
      _tags.value.clear()
      triggerRef(_tags)
    },
  }
})

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useTagStore, import.meta.hot))
}
