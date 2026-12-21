import type { ShareLimitActionString, ShareLimitsModeString } from '@/types/vuetorrent'

export default interface Category {
  name: string
  savePath: string
  downloadPathEnabled?: boolean
  downloadPath?: string
  download_path?: string | boolean | undefined

  ratioLimit?: number
  seedingTimeLimit?: number
  inactiveSeedingTimeLimit?: number
  shareLimitsMode?: ShareLimitsModeString
  shareLimitAction?: ShareLimitActionString

  ratio_limit?: number
  seeding_time_limit?: number
  inactive_seeding_time_limit?: number
  share_limits_mode?: ShareLimitsModeString
  share_limit_action?: ShareLimitActionString
}
