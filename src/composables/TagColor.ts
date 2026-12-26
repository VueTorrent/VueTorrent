import { TinyColor } from '@ctrl/tinycolor'
import { computed } from 'vue'
import { useTheme } from 'vuetify'
import { ThemeMode } from '@/constants/vuetorrent'
import { getColorFromName } from '@/helpers'
import { useVueTorrentStore } from '@/stores/vuetorrent'

export function useTagColor() {
  const { current } = useTheme()
  const vueTorrentStore = useVueTorrentStore()

  const isDarkOledTheme = computed(() => vueTorrentStore.theme.mode === ThemeMode.DARK && vueTorrentStore.theme.dark === 'dark-oled')

  function getGeneratedColor(name: string) {
    return getColorFromName(name, (color: TinyColor) => (isDarkOledTheme.value ? color.darken(30) : color))
  }

  /** The color of a tag, ignoring the custom one. */
  function getDefaultTagColor(tag: string): string {
    return vueTorrentStore.enableHashColors ? getGeneratedColor(tag) : (current.value.colors.tag as string)
  }

  return {
    getGeneratedColor,
    getDefaultTagColor,
  }
}
