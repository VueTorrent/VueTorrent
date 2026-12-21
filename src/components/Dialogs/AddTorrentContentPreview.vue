<script lang="ts" setup>
import { storeToRefs } from 'pinia'
import { computed, onBeforeMount, onUnmounted, ref, shallowRef, watch } from 'vue'
import { toast } from 'vue3-toastify'
import FileTree from '@/components/Core/FileTree'
import RightClickMenu from '@/components/Core/RightClickMenu'
import { createFileInput, createLinkInput, TorrentPreviewInput, useDialog, useI18nUtils } from '@/composables'
import { buildFilePriorities, getMetadataInfohash, metadataToFileTreeSources } from '@/helpers'
import qbit from '@/services/qbit'
import { useAddTorrentStore, useTorrentStore, useVueTorrentStore } from '@/stores'
import { AddTorrentPayload } from '@/types/qbit/payloads'

const props = defineProps<{
  guid: string
  sources: string[]
  files: File[]
}>()

const { isOpened } = useDialog(props.guid)
const { t } = useI18nUtils()
const addTorrentStore = useAddTorrentStore()
const torrentStore = useTorrentStore()
const { expandContent } = storeToRefs(useVueTorrentStore())

const MAX_FETCH_RETRIES = 60

const inputs = shallowRef<TorrentPreviewInput[]>([])
const activeTab = ref(0)
let disposed = false

const activeInput = computed(() => inputs.value[activeTab.value])

const selectItems = computed(() => inputs.value.map((input, index) => ({ title: tabLabel(input, index), value: index })))

const canAddAll = computed(() => addTorrentStore.isCategoryValid && inputs.value.some(input => input.status === 'ready'))

async function loadMetadata(input: TorrentPreviewInput) {
  if (input.type === 'file') return torrentStore.parseMetadata(input.torrentFile)

  let metadata = await qbit.fetchMetadata(input.source)
  let retries = 0
  while (metadata === undefined && retries < MAX_FETCH_RETRIES && !disposed) {
    await new Promise(resolve => setTimeout(resolve, 1000))
    metadata = await qbit.fetchMetadata(input.source)
    retries++
  }
  return metadata
}

async function fetchInput(input: TorrentPreviewInput) {
  if (input.status !== 'idle') return
  input.status = 'fetching'
  try {
    const metadata = await loadMetadata(input)
    if (disposed) return
    if (metadata === undefined) {
      input.status = 'error'
      return
    }
    input.metadata = metadata
    input.files = metadataToFileTreeSources(metadata)
    if (expandContent.value) input.tree.expandAll()
    input.status = 'ready'
  } catch {
    input.status = 'error'
  }
}

function hasChangedPriorities(input: TorrentPreviewInput) {
  const initial = new Map(metadataToFileTreeSources(input.metadata!).map(file => [file.index, file.priority]))
  return input.files.some(file => initial.get(file.index) !== file.priority)
}

function addInput(input: TorrentPreviewInput, payload: AddTorrentPayload) {
  const changed = hasChangedPriorities(input)
  const params = changed ? { ...payload, filePriorities: buildFilePriorities(input.files) } : payload

  switch (input.type) {
    case 'link':
      return torrentStore.addTorrents([], input.source, params)
    case 'file':
      // Priorities cannot be sent along with an upload, and are only accepted for metadata the server still caches.
      if (changed) return torrentStore.addTorrents([], getMetadataInfohash(input.metadata!), params)
      return torrentStore.addTorrents([input.torrentFile], '', params)
  }
}

async function addAll() {
  const payload = addTorrentStore.buildPayload()
  const pendingInputs = inputs.value.filter(input => input.status === 'ready' && !input.submitted)
  const errored = inputs.value.filter(input => input.status === 'error').length
  const results = await Promise.allSettled(pendingInputs.map(input => addInput(input, payload)))

  const addedSources: string[] = []
  const addedFiles = new Set<File>()
  let rejected = 0
  results.forEach((result, index) => {
    const input = pendingInputs[index]
    if (result.status === 'fulfilled') {
      input.submitted = true
      switch (input.type) {
        case 'link':
          addedSources.push(input.source)
          break
        case 'file':
          addedFiles.add(input.torrentFile)
          break
      }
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

  if (addedFiles.size > 0) {
    addTorrentStore.files = addTorrentStore.files.filter(file => !addedFiles.has(file))
  }

  const failed = rejected + errored
  if (failed === 0) {
    toast.success(t('dialogs.preview.add_success', addedSources.length + addedFiles.size))
    close()
  } else {
    toast.error(t('dialogs.preview.add_error', failed))
  }
}

function tabLabel(input: TorrentPreviewInput, index: number): string {
  if (input.status === 'ready' && input.metadata?.info.name) {
    return input.metadata.info.name
  }
  if (input.type === 'file') {
    return input.torrentFile.name
  }
  return t('dialogs.preview.input', { n: index + 1 })
}

function close() {
  isOpened.value = false
}

inputs.value = [...props.files.map(createFileInput), ...props.sources.map(createLinkInput)]

onBeforeMount(() => {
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

      <v-card-text class="preview-card-text">
        <v-select
          v-model="activeTab"
          :items="selectItems"
          :label="t('dialogs.preview.select_input')"
          variant="outlined"
          density="compact"
          hide-details
          class="mb-4 preview-select" />

        <div v-if="activeInput?.status === 'fetching'" class="d-flex align-center justify-center py-8">
          <v-progress-circular indeterminate color="accent" />
          <span class="ml-3">{{ t('dialogs.preview.fetching') }}</span>
        </div>
        <v-alert v-else-if="activeInput?.status === 'error'" type="error">{{ t('dialogs.preview.error') }}</v-alert>
        <div v-else-if="activeInput?.status === 'ready'" class="preview-tree">
          <FileTree :key="activeTab" :tree="activeInput.tree" :show-progress="false" />
        </div>
      </v-card-text>

      <div
        v-if="activeInput"
        class="preview-context-menu"
        :style="{ left: `${activeInput.tree.rightClickProperties.offset[0]}px`, top: `${activeInput.tree.rightClickProperties.offset[1]}px` }">
        <RightClickMenu v-model="activeInput.tree.rightClickProperties.isVisible" :menu-data="activeInput.menuData()" />
      </div>

      <v-card-actions class="mb-2">
        <v-spacer />
        <v-btn :text="t('dialogs.preview.add_all')" color="accent" variant="elevated" :disabled="!canAddAll" @click="addAll" />
        <v-btn :text="t('common.close')" variant="flat" @click="close" />
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped lang="scss">
.preview-card-text {
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.preview-select {
  flex: none;
}

.preview-tree {
  flex: 1 1 0;
  min-height: 0;
}

.preview-context-menu {
  position: fixed;
}
</style>
