import type { AddTorrentParams } from '@/types/qbit/models'
import type { AddTorrentPayload } from '@/types/qbit/payloads'

/**
 * First WebAPI version where `skip_checking` was replaced by `seedMode` / `seed_mode`.
 * @since WebAPI >= v2.16.0 (qBittorrent 5.3.0)
 */
export const SEED_MODE_WEBAPI_VERSION = '2.16.0'

export type WireTorrentParams = AddTorrentParams & {
  /** @deprecated Removed in WebAPI >= v2.16.0 (qBittorrent 5.3.0), replaced by `seed_mode` */
  skip_checking?: boolean
}

export function readSeedMode(params: WireTorrentParams): AddTorrentParams {
  const { seed_mode, skip_checking, ...rest } = params
  return { ...rest, seed_mode: seed_mode ?? skip_checking }
}

export function writeSeedMode(params: AddTorrentParams, supportsSeedMode: boolean): WireTorrentParams {
  const { seed_mode, ...rest } = params
  return supportsSeedMode ? { ...rest, seed_mode } : { ...rest, skip_checking: seed_mode }
}

export function seedModePayload(seedMode: boolean | undefined, supportsSeedMode: boolean): Pick<AddTorrentPayload, 'seedMode' | 'skip_checking'> {
  return supportsSeedMode ? { seedMode } : { skip_checking: seedMode }
}
