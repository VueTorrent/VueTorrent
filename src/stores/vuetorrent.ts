import { useMediaQuery } from '@vueuse/core'
import { acceptHMRUpdate, defineStore } from 'pinia'
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { toast } from 'vue3-toastify'
import { useTheme } from 'vuetify'
import { useI18nUtils } from '@/composables'
import {
  DashboardProperty,
  defaultDateFormat,
  defaultDurationFormat,
  PropertyData,
  propsData,
  propsMetadata,
  ThemeMode,
  TitleOptions,
  TorrentDetailTab,
  TorrentProperty,
} from '@/constants/vuetorrent'
import { jsonDeserialize, jsonSerialize } from '@/helpers/json'
import { applyLocale } from '@/helpers/locale'
import { migrateShareLimitSortKeys } from '@/helpers/sort'
import { DarkLegacy, LightLegacy } from '@/themes'
import type { SearchPreset, SearchSortBy } from '@/types/vuetorrent'

export const useVueTorrentStore = defineStore(
  'vuetorrent',
  () => {
    const language = ref('en')
    const theme = reactive({
      mode: ThemeMode.SYSTEM,
      light: LightLegacy.id,
      dark: DarkLegacy.id,
    })
    const showSpeedInTitle = ref(false)
    /** @deprecated */
    const deleteWithFiles = ref(false)
    const uiTitleType = ref(TitleOptions.DEFAULT)
    const uiTitleCustom = ref('')
    const uiBrandPreText = ref('Vue')
    const uiBrandPostText = ref('Torrent')
    const uiBrandPreColor = ref<string | null>(null)
    const uiBrandPostColor = ref<string | null>(null)
    const hideChipIfUnset = ref(false)
    const enableRatioColors = ref(true)
    const enableHashColors = ref(true)
    const paginationSize = ref(15)
    const dateFormat = ref(defaultDateFormat)
    const durationFormat = ref(defaultDurationFormat)
    const isShutdownButtonVisible = ref(false)
    const useBitSpeed = ref(false)
    const expandContent = ref(true)
    const useBinarySize = ref(false)
    const refreshInterval = ref(2000)
    const fileContentInterval = ref(5000)
    const useIdForRssLinks = ref(false)
    const hideColoredChip = ref(false)
    const hideZeroStateEta = ref(false)
    const displayGraphLimits = ref(true)
    const useEmojiState = ref(true)
    const fetchExternalIpInfo = ref(false)
    // Default to the OS-level preference; a value saved by the user takes precedence once the persisted state is restored
    const prefersReducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
    const reduceMotion = ref(prefersReducedMotion.value)
    const keepDefaultTransitions = computed(() => !reduceMotion.value)
    const enableRawValueTooltips = ref(true)
    const thousandSeparator = ref(' ')
    const defaultTorrentDetailTab = ref(TorrentDetailTab.LAST_OPENED)
    const searchEngineSortBy = ref<SearchSortBy[]>([])
    /** Saved search presets, in creation order. */
    const searchPresets = ref<SearchPreset[]>([])
    /** Id of the preset applied automatically to new search tabs, or `null` for none. */
    const searchPresetDefaultId = ref<string | null>(null)
    const tableColumnWidths = ref<Record<string, Record<string, number>>>({})
    const torrentSortFavourites = ref<Set<string>>(new Set())
    const tagFavourites = ref<Set<string>>(new Set())
    const categoryFavourites = ref<Set<string>>(new Set())
    const logoutUrl = ref('')

    const _busyProperties = ref<PropertyData>(JSON.parse(JSON.stringify(propsData)))
    const _doneProperties = ref<PropertyData>(JSON.parse(JSON.stringify(propsData)))

    const _busyGridProperties = ref<PropertyData>(JSON.parse(JSON.stringify(propsData)))
    const _doneGridProperties = ref<PropertyData>(JSON.parse(JSON.stringify(propsData)))

    const _tableProperties = ref<PropertyData>(JSON.parse(JSON.stringify(propsData)))

    const isInfiniteScrollActive = computed(() => paginationSize.value === -1)

    const busyTorrentProperties = computed<TorrentProperty[]>(() => {
      const formattedPpt: TorrentProperty[] = new Array(Object.keys(propsData).length)

      for (const [k, v] of Object.entries(_busyProperties.value)) {
        formattedPpt[v.order - 1] = {
          name: k as DashboardProperty,
          ...v,
          ...propsMetadata[k],
        }
      }
      return formattedPpt
    })
    const doneTorrentProperties = computed<TorrentProperty[]>(() => {
      const formattedPpt: TorrentProperty[] = new Array(Object.keys(propsData).length)

      for (const [k, v] of Object.entries(_doneProperties.value)) {
        formattedPpt[v.order - 1] = {
          name: k as DashboardProperty,
          ...v,
          ...propsMetadata[k],
        }
      }
      return formattedPpt
    })

    const busyGridProperties = computed<TorrentProperty[]>(() => {
      const formattedPpt: TorrentProperty[] = new Array(Object.keys(propsData).length)

      for (const [k, v] of Object.entries(_busyGridProperties.value)) {
        formattedPpt[v.order - 1] = {
          name: k as DashboardProperty,
          ...v,
          ...propsMetadata[k],
        }
      }
      return formattedPpt
    })
    const doneGridProperties = computed<TorrentProperty[]>(() => {
      const formattedPpt: TorrentProperty[] = new Array(Object.keys(propsData).length)

      for (const [k, v] of Object.entries(_doneGridProperties.value)) {
        formattedPpt[v.order - 1] = {
          name: k as DashboardProperty,
          ...v,
          ...propsMetadata[k],
        }
      }
      return formattedPpt
    })

    const tableProperties = computed<TorrentProperty[]>(() => {
      const formattedPpt: TorrentProperty[] = new Array(Object.keys(propsData).length)

      for (const [k, v] of Object.entries(_tableProperties.value)) {
        formattedPpt[v.order - 1] = {
          name: k as DashboardProperty,
          ...v,
          ...propsMetadata[k],
        }
      }
      return formattedPpt
    })

    const i18n = useI18nUtils()
    const router = useRouter()
    const themeVuetify = useTheme()

    watch(language, setLanguage)

    const mediaQueryPreferDark = useMediaQuery('(prefers-color-scheme: dark)')
    watch(mediaQueryPreferDark, updateTheme)

    async function setLanguage(newLang: string) {
      const applied = await applyLocale(i18n, newLang)
      if (applied) return

      // The language could not be loaded, so the previous one is still active: put the selection back instead of showing one that isn't used.
      // Do it once the latest request is the one that failed, so that an older failure can't undo a more recent choice.
      if (language.value === newLang) {
        language.value = i18n.locale.value
        toast.error(i18n.t('toast.locale.load_error'))
      }
    }

    function updateTheme() {
      switch (theme.mode) {
        case ThemeMode.LIGHT:
          void themeVuetify.change(theme.light)
          break
        case ThemeMode.DARK:
          void themeVuetify.change(theme.dark)
          break
        case ThemeMode.SYSTEM:
          void themeVuetify.change(mediaQueryPreferDark.value ? theme.dark : theme.light)
      }
    }

    function toggleTheme() {
      switch (theme.mode) {
        // if light, switch to dark
        case ThemeMode.LIGHT:
          theme.mode = ThemeMode.DARK
          break
        // if dark, switch to system
        case ThemeMode.DARK:
          theme.mode = ThemeMode.SYSTEM
          break
        // if system, switch to light
        case ThemeMode.SYSTEM:
          theme.mode = ThemeMode.LIGHT
      }
    }
    watch(theme, updateTheme)

    async function redirectToLogin() {
      await router.push({ name: 'login', query: { redirect: router.currentRoute.value.path } })
    }

    function updateBusyProperties(values: TorrentProperty[]) {
      values.forEach((ppt, index) => {
        _busyProperties.value[ppt.name].active = ppt.active
        _busyProperties.value[ppt.name].order = index + 1
      })
    }

    function updateDoneProperties(values: TorrentProperty[]) {
      values.forEach((ppt, index) => {
        _doneProperties.value[ppt.name].active = ppt.active
        _doneProperties.value[ppt.name].order = index + 1
      })
    }

    function updateBusyGridProperties(values: TorrentProperty[]) {
      values.forEach((ppt, index) => {
        _busyGridProperties.value[ppt.name].active = ppt.active
        _busyGridProperties.value[ppt.name].order = index + 1
      })
    }

    function updateDoneGridProperties(values: TorrentProperty[]) {
      values.forEach((ppt, index) => {
        _doneGridProperties.value[ppt.name].active = ppt.active
        _doneGridProperties.value[ppt.name].order = index + 1
      })
    }

    function updateTableProperties(values: TorrentProperty[]) {
      values.forEach((ppt, index) => {
        _tableProperties.value[ppt.name].active = ppt.active
        _tableProperties.value[ppt.name].order = index + 1
      })
    }

    function setTableColumnWidth(tableKey: string, columnKey: string, width: number) {
      if (!tableKey || !columnKey || !Number.isFinite(width) || width <= 0) return
      if (!tableColumnWidths.value[tableKey]) {
        tableColumnWidths.value[tableKey] = {}
      }
      tableColumnWidths.value[tableKey][columnKey] = width
    }

    function clearTableColumnWidth(tableKey: string, columnKey: string) {
      if (!tableKey || !columnKey) return
      const tableEntry = tableColumnWidths.value[tableKey]
      if (!tableEntry) return
      delete tableEntry[columnKey]
      if (!Object.keys(tableEntry).length) {
        delete tableColumnWidths.value[tableKey]
      }
    }

    function isTorrentSortFavourite(value: string) {
      return torrentSortFavourites.value.has(value)
    }

    function toggleFavourite(favourites: Set<string>, value: string) {
      if (favourites.has(value)) {
        favourites.delete(value)
      } else {
        favourites.add(value)
      }
    }

    function toggleTorrentSortFavourite(value: string) {
      toggleFavourite(torrentSortFavourites.value, value)
    }

    function isTagFavourite(name: string) {
      return tagFavourites.value.has(name)
    }

    function toggleTagFavourite(name: string) {
      toggleFavourite(tagFavourites.value, name)
    }

    function renameTagFavourite(oldName: string, newName: string) {
      if (tagFavourites.value.delete(oldName)) tagFavourites.value.add(newName)
    }

    function removeTagFavourites(names: string[]) {
      names.forEach(name => tagFavourites.value.delete(name))
    }

    function isCategoryFavourite(name: string) {
      return categoryFavourites.value.has(name)
    }

    function toggleCategoryFavourite(name: string) {
      toggleFavourite(categoryFavourites.value, name)
    }

    function renameCategoryFavourite(oldName: string, newName: string) {
      if (categoryFavourites.value.delete(oldName)) categoryFavourites.value.add(newName)
    }

    function removeCategoryFavourites(names: string[]) {
      names.forEach(name => categoryFavourites.value.delete(name))
    }

    function toggleBusyProperty(name: DashboardProperty) {
      _busyProperties.value[name].active = !_busyProperties.value[name].active
    }

    function toggleDoneProperty(name: DashboardProperty) {
      _doneProperties.value[name].active = !_doneProperties.value[name].active
    }

    function toggleBusyGridProperty(name: DashboardProperty) {
      _busyGridProperties.value[name].active = !_busyGridProperties.value[name].active
    }

    function toggleDoneGridProperty(name: DashboardProperty) {
      _doneGridProperties.value[name].active = !_doneGridProperties.value[name].active
    }

    function toggleTableProperty(name: DashboardProperty) {
      _tableProperties.value[name].active = !_tableProperties.value[name].active
    }

    return {
      theme,
      dateFormat,
      durationFormat,
      deleteWithFiles,
      fileContentInterval,
      hideChipIfUnset,
      enableRatioColors,
      enableRawValueTooltips,
      thousandSeparator,
      enableHashColors,
      isShutdownButtonVisible,
      language,
      paginationSize,
      refreshInterval,
      showSpeedInTitle,
      uiTitleType,
      uiTitleCustom,
      uiBrandPreText,
      uiBrandPostText,
      uiBrandPreColor,
      uiBrandPostColor,
      useBinarySize,
      useBitSpeed,
      useIdForRssLinks,
      hideColoredChip,
      hideZeroStateEta,
      _busyProperties,
      busyTorrentProperties,
      _doneProperties,
      doneTorrentProperties,
      _busyGridProperties,
      busyGridProperties,
      _doneGridProperties,
      doneGridProperties,
      _tableProperties,
      tableProperties,
      isInfiniteScrollActive,
      displayGraphLimits,
      useEmojiState,
      fetchExternalIpInfo,
      tableColumnWidths,
      torrentSortFavourites,
      isTorrentSortFavourite,
      toggleTorrentSortFavourite,
      tagFavourites,
      isTagFavourite,
      toggleTagFavourite,
      renameTagFavourite,
      removeTagFavourites,
      categoryFavourites,
      isCategoryFavourite,
      toggleCategoryFavourite,
      renameCategoryFavourite,
      removeCategoryFavourites,
      setLanguage,
      updateTheme,
      toggleTheme,
      redirectToLogin,
      updateBusyProperties,
      updateDoneProperties,
      updateBusyGridProperties,
      updateDoneGridProperties,
      updateTableProperties,
      setTableColumnWidth,
      clearTableColumnWidth,
      toggleBusyProperty,
      toggleDoneProperty,
      toggleBusyGridProperty,
      toggleDoneGridProperty,
      toggleTableProperty,
      expandContent,
      reduceMotion,
      keepDefaultTransitions,
      defaultTorrentDetailTab,
      searchEngineSortBy,
      searchPresets,
      searchPresetDefaultId,
      logoutUrl,
      $reset: () => {
        language.value = 'en'
        theme.mode = ThemeMode.SYSTEM
        theme.light = LightLegacy.id
        theme.dark = DarkLegacy.id
        showSpeedInTitle.value = false
        deleteWithFiles.value = false
        uiTitleType.value = TitleOptions.DEFAULT
        uiTitleCustom.value = ''
        uiBrandPreText.value = 'Vue'
        uiBrandPostText.value = 'Torrent'
        uiBrandPreColor.value = null
        uiBrandPostColor.value = null
        hideChipIfUnset.value = false
        enableRatioColors.value = true
        enableRawValueTooltips.value = true
        thousandSeparator.value = ' '
        enableHashColors.value = true
        paginationSize.value = 15
        dateFormat.value = defaultDateFormat
        durationFormat.value = defaultDurationFormat
        isShutdownButtonVisible.value = false
        useBitSpeed.value = false
        useBinarySize.value = false
        refreshInterval.value = 2000
        fileContentInterval.value = 5000
        useIdForRssLinks.value = false
        hideColoredChip.value = false
        hideZeroStateEta.value = false
        displayGraphLimits.value = true
        useEmojiState.value = true
        fetchExternalIpInfo.value = false
        expandContent.value = true
        reduceMotion.value = prefersReducedMotion.value
        defaultTorrentDetailTab.value = TorrentDetailTab.LAST_OPENED
        searchEngineSortBy.value = []
        searchPresets.value = []
        searchPresetDefaultId.value = null
        tableColumnWidths.value = {}
        torrentSortFavourites.value = new Set()
        tagFavourites.value = new Set()
        categoryFavourites.value = new Set()
        logoutUrl.value = ''

        _busyProperties.value = JSON.parse(JSON.stringify(propsData))
        _doneProperties.value = JSON.parse(JSON.stringify(propsData))

        _busyGridProperties.value = JSON.parse(JSON.stringify(propsData))
        _doneGridProperties.value = JSON.parse(JSON.stringify(propsData))

        _tableProperties.value = JSON.parse(JSON.stringify(propsData))
      },
    }
  },
  {
    persist: [
      {
        storage: localStorage,
        key: 'webuiSettings',
        serializer: {
          serialize: jsonSerialize,
          deserialize: value => migrateShareLimitSortKeys(jsonDeserialize(value)),
        },
      },
    ],
  }
)

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useVueTorrentStore, import.meta.hot))
}
