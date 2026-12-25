import { random, TinyColor } from '@ctrl/tinycolor'
import { TorrentState } from '@/constants/vuetorrent'

function djb2Hash(str: string): number {
  let hash = 5381
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 33) ^ str.charCodeAt(i)
  }
  return hash >>> 0 // ensure non-negative integer
}

export function getColorFromName(name: string, transform?: (color: TinyColor) => TinyColor) {
  const color = random({
    seed: djb2Hash(name),
  })

  if (transform) return transform(color).toHexString()
  else return color.toHexString()
}

export type RatioColorThresholds = { bad?: number; almost?: number; good?: number }

const DEFAULT_RATIO_BAD = 0.5
const DEFAULT_RATIO_ALMOST = 1
const DEFAULT_RATIO_GOOD = 5

export function getRatioColor(ratio: number, thresholds: RatioColorThresholds = {}) {
  const bad = thresholds.bad ?? DEFAULT_RATIO_BAD
  const almost = thresholds.almost ?? DEFAULT_RATIO_ALMOST
  const good = thresholds.good ?? DEFAULT_RATIO_GOOD

  if (ratio < bad) return 'text-ratio-bad'
  if (ratio < almost) return 'text-ratio-almost'
  if (ratio < good) return 'text-ratio-good'
  return 'text-ratio-best'
}

export function getTorrentStateValue(state: TorrentState) {
  return TorrentState[state].toLowerCase()
}

export function getTorrentStateColor(state: TorrentState) {
  return `torrent-${getTorrentStateValue(state)}`
}
