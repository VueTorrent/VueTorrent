<script lang="ts" setup>
import { storeToRefs } from 'pinia'
import { computed, markRaw, onBeforeMount, onUnmounted, ref, shallowReactive, shallowRef, watch } from 'vue'
import { toast } from 'vue3-toastify'
import FileTree from '@/components/Core/FileTree'
import RightClickMenu from '@/components/Core/RightClickMenu'
import { useDialog, useFileTree, useFileTreeMenu, useI18nUtils, UseFileTreeReturn } from '@/composables'
import { buildFilePriorities, metadataToFileTreeSources, withFilePriority } from '@/helpers'
import qbit from '@/services/qbit'
import { useAddTorrentStore, useTorrentStore, useVueTorrentStore } from '@/stores'
import { TorrentMetadata } from '@/types/qbit/models'
import { FileTreeSource, RightClickMenuEntryType } from '@/types/vuetorrent'

const props = defineProps<{
  guid: string
  sources: string[]
}>()

const { isOpened } = useDialog(props.guid)
const { t } = useI18nUtils()
const addTorrentStore = useAddTorrentStore()
const torrentStore = useTorrentStore()
const { expandContent } = storeToRefs(useVueTorrentStore())

type PreviewStatus = 'idle' | 'fetching' | 'ready' | 'error'

interface PreviewInput {
  source: string
  metadata?: TorrentMetadata
  files: FileTreeSource[]
  tree: UseFileTreeReturn
  menuData: () => RightClickMenuEntryType[]
  status: PreviewStatus
  submitted: boolean
}

const MAX_FETCH_RETRIES = 60

const inputs = shallowRef<PreviewInput[]>([])
const activeTab = ref(0)
let disposed = false

const activeInput = computed(() => inputs.value[activeTab.value])

const selectItems = computed(() => inputs.value.map((input, index) => ({ title: tabLabel(input, index), value: index })))

const canAddAll = computed(() => inputs.value.some(input => input.status === 'ready'))

function createInput(source: string): PreviewInput {
  const state = shallowReactive<Pick<PreviewInput, 'source' | 'metadata' | 'files' | 'status' | 'submitted'>>({
    source,
    files: [],
    status: 'idle',
    submitted: false,
  })

  const tree = markRaw(
    useFileTree(() => state.files, {
      onSetPriority: (ids, priority) => {
        state.files = withFilePriority(state.files, ids, priority)
      },
    })
  )
  const { priorityEntries, expansionEntries } = useFileTreeMenu(tree)

  return Object.assign(state, { tree, menuData: () => [...priorityEntries.value, ...expansionEntries.value] })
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
    input.files = metadataToFileTreeSources(metadata)
    if (expandContent.value) input.tree.expandAll()
    input.status = 'ready'
  } catch {
    input.status = 'error'
  }
}

async function addAll() {
  const payload = addTorrentStore.buildPayload()
  const pendingInputs = inputs.value.filter(input => input.status === 'ready' && !input.submitted)
  const errored = inputs.value.filter(input => input.status === 'error').length
  const results = await Promise.allSettled(
    pendingInputs.map(input => {
      const withPriorities = { ...payload, filePriorities: buildFilePriorities(input.files) }
      return torrentStore.addTorrents([], input.source, withPriorities)
    })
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

function close() {
  isOpened.value = false
}

inputs.value = props.sources.map(createInput)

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
