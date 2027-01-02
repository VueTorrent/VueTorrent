import { useSorted } from '@vueuse/core'
import { acceptHMRUpdate, defineStore, storeToRefs } from 'pinia'
import { computed, ref, shallowRef, triggerRef } from 'vue'
import { useAppStore } from './app'
import { useChipColorStore } from './chipColors'
import { useTorrentStore } from './torrents'
import { useVueTorrentStore } from './vuetorrent'
import { buildCategoryTree, comparators, flattenCategoryTree, isCategoryOrDescendant, isSubcategoriesEnabled, resolveSubcategoriesMode, reuseIfSameMap } from '@/helpers'
import qbit from '@/services/qbit'
import { Category } from '@/types/qbit/models'

export const useCategoryStore = defineStore('categories', () => {
  /** Key: Category name */
  const _categoryMap = shallowRef<Map<string, Category>>(new Map())
  const categories = useSorted(
    () => Array.from(_categoryMap.value.values()),
    (a, b) => comparators.text.asc(a.name, b.name)
  )

  const { torrents } = storeToRefs(useTorrentStore())
  const appStore = useAppStore()

  /**
   * Raw `use_subcategories` from `server_state`, fed by the maindata store.
   * @since WebAPI >= v2.9.0 (qBittorrent 4.6.0), removed in WebAPI >= v2.15.0 (qBittorrent 5.2.0)
   */
  const serverUseSubcategories = ref<boolean>()

  const subcategoriesMode = computed(() => resolveSubcategoriesMode(appStore.isWebApiVersionAtLeast))
  const subcategoriesEnabled = computed(() => isSubcategoriesEnabled(subcategoriesMode.value, serverUseSubcategories.value))

  const torrentsByCategory = computed<ReadonlyMap<string, number>>(previous => {
    const counts = new Map<string, number>()
    for (const torrent of torrents.value) {
      counts.set(torrent.category, (counts.get(torrent.category) ?? 0) + 1)
    }
    return reuseIfSameMap(previous, counts)
  })
  const categoryTree = computed(() => buildCategoryTree(categories.value, torrentsByCategory.value, subcategoriesEnabled.value))
  const categoryNodes = computed(() => flattenCategoryTree(categoryTree.value))

  const unusedCategories = computed(() => categoryNodes.value.filter(c => c.totalCount === 0).map(c => c.name))

  /** Removing a category also removes its subcategories. */
  const topLevelUnusedCategories = computed(() => {
    if (!subcategoriesEnabled.value) return unusedCategories.value

    const unused = new Set(unusedCategories.value)
    return categoryNodes.value.filter(c => unused.has(c.name) && (c.parent === undefined || !unused.has(c.parent))).map(c => c.name)
  })

  function getDescendantNames(name: string) {
    if (!subcategoriesEnabled.value) return []
    return categories.value.filter(c => c.name !== name && isCategoryOrDescendant(c.name, name)).map(c => c.name)
  }

  function normalizeCategory(catName: string, qbitCat: Partial<Category>, oldCat?: Category): Category {
    return {
      name: qbitCat.name ?? oldCat?.name ?? catName,
      savePath: qbitCat.savePath ?? oldCat?.savePath ?? '',
      downloadPathEnabled: qbitCat.download_path !== undefined ? qbitCat.download_path !== false : (oldCat?.downloadPathEnabled ?? false),
      downloadPath: qbitCat.download_path !== undefined ? (typeof qbitCat.download_path === 'string' ? qbitCat.download_path : '') : (oldCat?.downloadPath ?? ''),
      ratioLimit: qbitCat.ratio_limit ?? oldCat?.ratioLimit,
      seedingTimeLimit: qbitCat.seeding_time_limit ?? oldCat?.seedingTimeLimit,
      inactiveSeedingTimeLimit: qbitCat.inactive_seeding_time_limit ?? oldCat?.inactiveSeedingTimeLimit,
      shareLimitsMode: qbitCat.share_limits_mode ?? oldCat?.shareLimitsMode,
      shareLimitAction: qbitCat.share_limit_action ?? oldCat?.shareLimitAction,
    }
  }

  function syncFromMaindata(fullUpdate: boolean, entries: [string, Partial<Category>][], removed?: string[]) {
    if (fullUpdate) {
      _categoryMap.value = new Map(entries.map(([catName, qbitCat]) => [catName, normalizeCategory(catName, qbitCat)]))
      return
    }

    if (entries.length === 0 && !removed?.length) return

    for (const [catName, qbitCat] of entries) {
      _categoryMap.value.set(catName, normalizeCategory(catName, qbitCat, _categoryMap.value.get(catName)))
    }
    removed?.forEach(c => _categoryMap.value.delete(c))
    triggerRef(_categoryMap)
  }

  function getCategoryFromName(categoryName?: string) {
    if (!categoryName) return
    return _categoryMap.value.get(categoryName)
  }

  async function createCategory(category: Category) {
    await qbit.createCategory(category)
  }

  async function editCategory(category: Category, oldCategory?: string) {
    if (oldCategory) {
      // Create new category
      await qbit.createCategory(category)

      // Move old category torrent to new location
      await qbit.editCategory({ name: oldCategory, savePath: category.savePath, downloadPathEnabled: category.downloadPathEnabled, downloadPath: category.downloadPath })

      // Get list of torrents in old category and move them to new category
      const torrents = await qbit.getTorrents({ category: oldCategory })
      if (torrents.length > 0) {
        await qbit.setCategory(
          torrents.map(torrent => torrent.hash),
          category.name
        )
      }

      // Delete old category
      await qbit.deleteCategory([oldCategory])
      useChipColorStore().renameColor('category', oldCategory, category.name)
      useVueTorrentStore().renameCategoryFavourite(oldCategory, category.name)
      return torrents.length
    } else {
      await qbit.editCategory(category)
    }
  }

  async function deleteCategories(categoryNames: string[]) {
    // Subcategories are deleted along with their parent, so list them while they are still known.
    const removed = categoryNames.flatMap(name => [name, ...getDescendantNames(name)])
    await qbit.deleteCategory(categoryNames)
    useChipColorStore().removeColors('category', removed)
    useVueTorrentStore().removeCategoryFavourites(removed)
  }

  async function deleteUnusedCategories() {
    if (topLevelUnusedCategories.value.length === 0) return
    await deleteCategories(topLevelUnusedCategories.value)
  }

  return {
    serverUseSubcategories,
    subcategoriesMode,
    subcategoriesEnabled,
    categories,
    torrentsByCategory,
    categoryTree,
    categoryNodes,
    unusedCategories,
    getDescendantNames,
    syncFromMaindata,
    getCategoryFromName,
    createCategory,
    editCategory,
    deleteCategories,
    deleteUnusedCategories,
    $reset: () => {
      serverUseSubcategories.value = undefined
      _categoryMap.value.clear()
      triggerRef(_categoryMap)
    },
  }
})

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useCategoryStore, import.meta.hot))
}
