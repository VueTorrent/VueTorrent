import { acceptHMRUpdate, defineStore } from 'pinia'
import { computed, reactive, ref, shallowRef, triggerRef } from 'vue'
import { useAppStore } from './app'
import { usePreferenceStore } from './preferences'
import { isValidCategoryName, SEED_MODE_WEBAPI_VERSION, seedModePayload } from '@/helpers'
import { AddTorrentParams } from '@/types/qbit/models'
import { AddTorrentPayload } from '@/types/qbit/payloads'
import { AddTorrentOptions } from '@/types/vuetorrent'

export const useAddTorrentStore = defineStore(
  'addTorrents',
  () => {
    const appStore = useAppStore()
    const preferenceStore = usePreferenceStore()

    const isFirstInit = ref(true)

    const files = shallowRef<File[]>([])
    const urls = ref<string>('')

    const form = reactive<AddTorrentOptions>({
      cookie: undefined,
      firstLastPiecePrio: false,
      rename: undefined,
      sequentialDownload: false,
    })
    const addTorrentParams = reactive<AddTorrentParams>({})

    const isCategoryValid = computed(() => isValidCategoryName(addTorrentParams.category ?? ''))

    const pendingTorrentsCount = computed(() => files.value.length + urls.value.split('\n').filter(url => url.trim() !== '').length)

    function pushTorrentToQueue(torrentDescriptor: File | string) {
      if (torrentDescriptor instanceof File) {
        files.value.push(torrentDescriptor)
        triggerRef(files)
      } else {
        if (urls.value !== '') {
          urls.value += '\n'
        }
        urls.value += torrentDescriptor
      }
    }

    function buildPayload(params: AddTorrentParams = addTorrentParams, options: AddTorrentOptions = form): AddTorrentPayload {
      return {
        addToTopOfQueue: params.add_to_top_of_queue,
        autoTMM: params.use_auto_tmm,
        category: params.category,
        contentLayout: params.content_layout,
        cookie: options.cookie,
        dlLimit: params.download_limit,
        downloadPath: params.download_path,
        firstLastPiecePrio: options.firstLastPiecePrio,
        forced: params.forced,
        inactiveSeedingTimeLimit: params.inactive_seeding_time_limit,
        paused: params.stopped,
        stopped: params.stopped,
        ratioLimit: params.ratio_limit,
        rename: options.rename,
        savepath: params.save_path,
        seedingTimeLimit: params.seeding_time_limit,
        sequentialDownload: options.sequentialDownload,
        ...seedModePayload(params.seed_mode, appStore.isWebApiVersionAtLeast(SEED_MODE_WEBAPI_VERSION)),
        stopCondition: params.stop_condition,
        tags: params.tags?.join(','),
        upLimit: params.upload_limit,
        useDownloadPath: params.use_download_path,
      }
    }

    function tryInitForm() {
      if (!isFirstInit.value) {
        return true
      }

      const optionsLoaded = loadAddTorrentOptions()
      isFirstInit.value = !optionsLoaded
      return optionsLoaded
    }

    function resetForm() {
      urls.value = ''
      files.value = []

      form.cookie = undefined
      form.firstLastPiecePrio = false
      form.rename = undefined
      form.sequentialDownload = false

      return loadAddTorrentOptions()
    }

    function loadAddTorrentOptions() {
      if (!preferenceStore.preferences) {
        return false
      }

      addTorrentParams.add_to_top_of_queue = preferenceStore.preferences.add_to_top_of_queue
      addTorrentParams.category = undefined
      addTorrentParams.content_layout = preferenceStore.preferences.torrent_content_layout
      addTorrentParams.download_limit = undefined
      addTorrentParams.download_path = preferenceStore.preferences.temp_path_enabled ? preferenceStore.preferences.temp_path : undefined
      addTorrentParams.forced = undefined
      addTorrentParams.inactive_seeding_time_limit = undefined
      addTorrentParams.ratio_limit = undefined
      addTorrentParams.save_path = preferenceStore.preferences.save_path
      addTorrentParams.seeding_time_limit = undefined
      addTorrentParams.seed_mode = false
      addTorrentParams.stop_condition = preferenceStore.preferences.torrent_stop_condition
      addTorrentParams.stopped = preferenceStore.preferences.add_stopped_enabled ?? preferenceStore.preferences.start_paused_enabled
      addTorrentParams.tags = undefined
      addTorrentParams.upload_limit = undefined
      addTorrentParams.use_auto_tmm = preferenceStore.preferences.auto_tmm_enabled
      addTorrentParams.use_download_path = preferenceStore.preferences.temp_path_enabled

      return true
    }

    return {
      isFirstInit,
      files,
      urls,
      form,
      addTorrentParams,
      isCategoryValid,
      pendingTorrentsCount,
      pushTorrentToQueue,
      buildPayload,
      tryInitForm,
      resetForm,
      $reset: () => {
        isFirstInit.value = !resetForm()
      },
    }
  },
  {
    persist: [{ storage: sessionStorage, omit: ['files'] }],
  }
)

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useAddTorrentStore, import.meta.hot))
}
