import { formatDataUnit, formatDataValue } from './data'
import { INFINITY_SYMBOL } from '@/constants/vuetorrent'

/** qBittorrent reports a torrent without a speed limit as 0 (before 4.5 also as -1). */
export function getSpeedLimit(limit: number) {
  return limit > 0 ? limit : Infinity
}

export function formatSpeedValue(speed: number, isBits: boolean) {
  if (speed === Infinity) return INFINITY_SYMBOL
  if (isBits) speed *= 8
  return formatDataValue(speed, false)
}

export function formatSpeedUnit(speed: number, isBits: boolean, bitUnit: string, byteUnit: string) {
  if (speed === Infinity) return ''
  if (isBits) speed *= 8
  const baseUnit = isBits ? bitUnit : byteUnit
  const unit = formatDataUnit(speed, false, baseUnit).slice(0, -baseUnit.length)
  return `${unit}${baseUnit}`
}

export function formatSpeed(speed: number, isBits: boolean, bitUnit: string, byteUnit: string) {
  if (speed === Infinity) return INFINITY_SYMBOL
  return `${formatSpeedValue(speed, isBits)} ${formatSpeedUnit(speed, isBits, bitUnit, byteUnit)}`
}
