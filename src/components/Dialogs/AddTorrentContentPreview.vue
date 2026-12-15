<script lang="ts" setup>
import { storeToRefs } from 'pinia'
import { computed, onBeforeMount, onUnmounted, ref, watch } from 'vue'
import { toast } from 'vue3-toastify'
import { useDialog, useI18nUtils, useNumberFormatter } from '@/composables'
import { FilePriority } from '@/constants/qbit'
import qbit from '@/services/qbit'
import { useAddTorrentStore, useTorrentStore } from '@/stores'
import { TorrentFile, TorrentMetadata } from '@/types/qbit/models'
import { AddTorrentPayload } from '@/types/qbit/payloads'

const props = defineProps<{
  guid: string
  sources: string[]
}>()

const { isOpened } = useDialog(props.guid)
const { t } = useI18nUtils()
const { formatData } = useNumberFormatter()
const addTorrentStore = useAddTorrentStore()
const { form, addTorrentParams } = storeToRefs(addTorrentStore)
const torrentStore = useTorrentStore()

type PreviewStatus = 'idle' | 'fetching' | 'ready' | 'error'

interface PreviewInput {
  source: string
  metadata?: TorrentMetadata
  files: TorrentFile[]
  selected: Set<number>
  status: PreviewStatus
  submitted: boolean
}

const MAX_FETCH_RETRIES = 60

const inputs = ref<PreviewInput[]>([])
const activeTab = ref(0)
let disposed = false

const activeInput = computed(() => inputs.value[activeTab.value])

const selectItems = computed(() => inputs.value.map((input, index) => ({ title: tabLabel(input, index), value: index })))

const canAddAll = computed(() => inputs.value.some(input => input.status === 'ready'))

const allSelected = computed({
  get: () => {
    const input = activeInput.value
    return !!input && input.files.length > 0 && input.files.every(file => input.selected.has(file.index))
  },
  set: (value: boolean) => {
    const input = activeInput.value
    if (!input) return
    if (value) {
      input.files.forEach(file => input.selected.add(file.index))
    } else {
      input.selected.clear()
    }
  },
})

function metadataToTorrentFiles(metadata: TorrentMetadata): TorrentFile[] {
  if (metadata.info.files && metadata.info.files.length > 0) {
    return metadata.info.files.map((file, index) => ({
      availability: 1,
      index,
      name: file.path,
      piece_range: [0, 0],
      priority: FilePriority.NORMAL,
      progress: 1,
      size: file.length,
    }))
  }
  return [
    {
      availability: 1,
      index: 0,
      name: metadata.info.name,
      piece_range: [0, 0],
      priority: FilePriority.NORMAL,
      progress: 1,
      size: metadata.info.length ?? 0,
    },
  ]
}

function computeFilePriorities(files: TorrentFile[], selected: Set<number>): string {
  return files.map(file => (selected.has(file.index) ? FilePriority.NORMAL : FilePriority.DO_NOT_DOWNLOAD)).join(',')
}

async function fetchInput(input: PreviewInput) {
  if (input.status !== 'idle') return
  input.status = 'fetching'
  try {
    let metadata = await qbit.fetchMetadata(input.source)
    let retries = 0
    while (metadata === undefined && retries < MAX_FETCH_RETRIES && !disposed) {
      await new Promise(resolve => setTimeout(resolve, 1000))
      metadata = await qbit.fetchMetadata(input.source)
      retries++
    }
    if (disposed) return
    if (metadata === undefined) {
      input.status = 'error'
      return
    }
    input.metadata = metadata
    input.files = metadataToTorrentFiles(metadata)
    input.selected = new Set(input.files.map(file => file.index))
    input.status = 'ready'
  } catch {
    input.status = 'error'
  }
}

function buildPayload(): AddTorrentPayload {
  return {
    addToTopOfQueue: addTorrentParams.value.add_to_top_of_queue,
    autoTMM: addTorrentParams.value.use_auto_tmm,
    category: addTorrentParams.value.category,
    contentLayout: addTorrentParams.value.content_layout,
    cookie: form.value.cookie,
    dlLimit: addTorrentParams.value.download_limit,
    downloadPath: addTorrentParams.value.download_path,
    firstLastPiecePrio: form.value.firstLastPiecePrio,
    forced: addTorrentParams.value.forced,
    inactiveSeedingTimeLimit: addTorrentParams.value.inactive_seeding_time_limit,
    paused: addTorrentParams.value.stopped,
    stopped: addTorrentParams.value.stopped,
    ratioLimit: addTorrentParams.value.ratio_limit,
    rename: form.value.rename,
    savepath: addTorrentParams.value.save_path,
    seedingTimeLimit: addTorrentParams.value.seeding_time_limit,
    sequentialDownload: form.value.sequentialDownload,
    skip_checking: addTorrentParams.value.skip_checking,
    stopCondition: addTorrentParams.value.stop_condition,
    tags: addTorrentParams.value.tags?.join(','),
    upLimit: addTorrentParams.value.upload_limit,
    useDownloadPath: addTorrentParams.value.use_download_path,
  }
}

async function addAll() {
  const payload = buildPayload()
  const pendingInputs = inputs.value.filter(input => input.status === 'ready' && !input.submitted)
  const errored = inputs.value.filter(input => input.status === 'error').length
  const results = await Promise.allSettled(
    pendingInputs.map(input => torrentStore.addTorrents([], input.source, { ...payload, filePriorities: computeFilePriorities(input.files, input.selected) }))
  )

  const addedSources: string[] = []
  let rejected = 0
  results.forEach((result, index) => {
    if (result.status === 'fulfilled') {
      pendingInputs[index].submitted = true
      addedSources.push(pendingInputs[index].source)
    } else {
      rejected++
    }
  })

  if (addedSources.length > 0) {
    const addedSet = new Set(addedSources.map(source => source.trim()))
    addTorrentStore.urls = addTorrentStore.urls
      .split('\n')
      .filter(url => url.trim() !== '' && !addedSet.has(url.trim()))
      .join('\n')
  }

  const failed = rejected + errored
  if (failed === 0) {
    toast.success(t('dialogs.preview.add_success', addedSources.length))
    close()
  } else {
    toast.error(t('dialogs.preview.add_error', failed))
  }
}

function tabLabel(input: PreviewInput, index: number): string {
  if (input.status === 'ready' && input.metadata?.info.name) {
    return input.metadata.info.name
  }
  return t('dialogs.preview.input', { n: index + 1 })
}

function isSelected(input: PreviewInput, index: number): boolean {
  return input.selected.has(index)
}

function setSelected(input: PreviewInput, index: number, value: boolean | null) {
  if (value) {
    input.selected.add(index)
  } else {
    input.selected.delete(index)
  }
}

function close() {
  isOpened.value = false
}

onBeforeMount(() => {
  inputs.value = props.sources.map(source => ({ source, files: [], selected: new Set(), status: 'idle', submitted: false }))
  if (inputs.value.length > 0) {
    void fetchInput(inputs.value[0])
  }
})

watch(activeTab, index => {
  const input = inputs.value[index]
  if (input && input.status === 'idle') {
    void fetchInput(input)
  }
})

onUnmounted(() => {
  disposed = true
})
</script>

<template>
  <v-dialog v-model="isOpened" fullscreen scrollable>
    <v-card>
      <v-card-title class="ios-margin">
        <v-toolbar color="transparent">
          <v-toolbar-title>{{ t('dialogs.preview.title') }}</v-toolbar-title>
          <v-btn icon="mdi-close" @click="close" />
        </v-toolbar>
      </v-card-title>

      <v-card-text>
        <v-select v-model="activeTab" :items="selectItems" :label="t('dialogs.preview.select_input')" variant="outlined" density="compact" hide-details class="mb-4" />

        <div v-if="activeInput?.status === 'fetching'" class="d-flex align-center justify-center py-8">
          <v-progress-circular indeterminate color="accent" />
          <span class="ml-3">{{ t('dialogs.preview.fetching') }}</span>
        </div>
        <v-alert v-else-if="activeInput?.status === 'error'" type="error">{{ t('dialogs.preview.error') }}</v-alert>
        <template v-else-if="activeInput?.status === 'ready'">
          <div class="d-flex align-center mb-2">
            <v-checkbox v-model="allSelected" :label="t('dialogs.preview.select_all')" color="accent" density="compact" hide-details />
          </div>
          <div class="preview-files-scroll">
            <v-list class="preview-files-list">
              <v-list-item v-for="file in activeInput.files" :key="file.index">
                <template #prepend>
                  <v-checkbox
                    :model-value="isSelected(activeInput, file.index)"
                    color="accent"
                    density="compact"
                    hide-details
                    @update:model-value="value => setSelected(activeInput, file.index, value)" />
                </template>
                <v-list-item-title class="preview-file-name">{{ file.name }}</v-list-item-title>
                <v-list-item-subtitle>{{ formatData({ data: file.size }) }}</v-list-item-subtitle>
              </v-list-item>
            </v-list>
          </div>
        </template>
      </v-card-text>

      <v-card-actions class="mb-2">
        <v-spacer />
        <v-btn :text="t('dialogs.preview.add_all')" color="accent" variant="elevated" :disabled="!canAddAll" @click="addAll" />
        <v-btn :text="t('common.close')" variant="flat" @click="close" />
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped lang="scss">
.preview-files-scroll {
  overflow-x: auto;
  overflow-y: hidden;
}

.preview-files-scroll :deep(.v-list) {
  min-width: 100%;
  width: max-content;
}

.preview-files-scroll :deep(.v-list-item) {
  max-width: none;
}

.preview-files-scroll :deep(.v-list-item__content),
.preview-files-scroll :deep(.v-list-item-title) {
  overflow: visible;
}

.preview-file-name {
  white-space: nowrap;
  text-overflow: clip;
}
</style>
