import { TinyColor } from '@ctrl/tinycolor'
import { computed } from 'vue'
import { useTheme } from 'vuetify'
import { ThemeMode } from '@/constants/vuetorrent'
import { getColorFromName } from '@/helpers'
import type { ChipColorKind } from '@/stores/chipColors'
import { useVueTorrentStore } from '@/stores/vuetorrent'

export function useChipColor() {
  const { current } = useTheme()
  const vueTorrentStore = useVueTorrentStore()

  const isDarkOledTheme = computed(() => vueTorrentStore.theme.mode === ThemeMode.DARK && vueTorrentStore.theme.dark === 'dark-oled')

  function getGeneratedColor(name: string) {
    return getColorFromName(name, (color: TinyColor) => (isDarkOledTheme.value ? color.darken(30) : color))
  }

  /** The color of a tag or category, ignoring the custom one. */
  function getDefaultColor(kind: ChipColorKind, name: string): string {
    return vueTorrentStore.enableHashColors ? getGeneratedColor(name) : (current.value.colors[kind] as string)
  }

  return {
    getGeneratedColor,
    getDefaultColor,
  }
}
