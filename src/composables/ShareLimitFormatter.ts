import { storeToRefs } from 'pinia'
import { useI18nUtils } from './i18n'
import { formatDuration } from '@/helpers'
import { useCategoryStore, useVueTorrentStore } from '@/stores'
import { Category } from '@/types/qbit/models'
import { Torrent } from '@/types/vuetorrent'

const GLOBAL_LIMIT = -2
const DISABLED_LIMIT = -1

type CategoryLimitKey = 'ratioLimit' | 'seedingTimeLimit' | 'inactiveSeedingTimeLimit'

export function useShareLimitFormatter() {
  const { t } = useI18nUtils()
  const { durationFormat } = storeToRefs(useVueTorrentStore())
  const categoryStore = useCategoryStore()

  /** Mirrors qBittorrent: the category, then its parents, set a limit unless it is the default. */
  function isSetByCategory(categoryName: string, key: CategoryLimitKey) {
    let name = categoryName
    while (name) {
      const category: Category | undefined = categoryStore.getCategoryFromName(name)
      if (category?.[key] !== undefined && category[key] !== GLOBAL_LIMIT) return true
      name = name.includes('/') ? name.slice(0, name.lastIndexOf('/')) : ''
    }
    return false
  }

  /**
   * @param limit The torrent's own limit (-2: inherited, -1: disabled).
   * @param effective The limit qBittorrent applies after resolving category and global fallbacks. -1 means disabled.
   * @param formatValue Formats a limit that is >= 0.
   */
  function formatLimit(torrent: Torrent, key: CategoryLimitKey, limit: number, effective: number | undefined, formatValue: (value: number) => string) {
    if (limit === DISABLED_LIMIT) return t('common.disabled')
    if (limit !== GLOBAL_LIMIT) return formatValue(limit)
    if (effective === undefined) return t('common.global_value')
    const resolved = effective < 0 ? t('common.disabled') : formatValue(effective)
    const marker = isSetByCategory(torrent.category, key) ? t('common.category_default_marker') : t('common.global_default_marker')
    return `${resolved} ${marker}`
  }

  function formatMinutes(value: number) {
    return formatDuration(value, 'm', durationFormat.value)
  }

  function formatRatioLimit(torrent: Torrent) {
    return formatLimit(torrent, 'ratioLimit', torrent.ratio_limit, torrent.max_ratio, value => value.toString())
  }

  function formatSeedingTimeLimit(torrent: Torrent) {
    return formatLimit(torrent, 'seedingTimeLimit', torrent.seeding_time_limit, torrent.max_seeding_time, formatMinutes)
  }

  function formatInactiveSeedingTimeLimit(torrent: Torrent) {
    return formatLimit(torrent, 'inactiveSeedingTimeLimit', torrent.inactive_seeding_time_limit, torrent.max_inactive_seeding_time, formatMinutes)
  }

  return { formatRatioLimit, formatSeedingTimeLimit, formatInactiveSeedingTimeLimit }
}
