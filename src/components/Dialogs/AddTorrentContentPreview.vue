<script lang="ts" setup>
import { isAxiosError } from 'axios'
import { storeToRefs } from 'pinia'
import { computed, h, onUnmounted, ref, shallowRef, toRaw, watch } from 'vue'
import { toast } from 'vue3-toastify'
import { useDisplay } from 'vuetify'
import AddTorrentFields from './AddTorrentFields.vue'
import TorrentMetadataPanel from './TorrentMetadataPanel.vue'
import FileTree from '@/components/Core/FileTree'
import RightClickMenu from '@/components/Core/RightClickMenu'
import { createFileInput, createLinkInput, TorrentPreviewInput, TorrentPreviewSettings, useDialog, useI18nUtils } from '@/composables'
import { buildFilePriorities, getMagnetName, getMetadataInfohash, isValidCategoryName, metadataToFileTreeSources } from '@/helpers'
import qbit from '@/services/qbit'
import { useAddTorrentStore, useAppStore, useTorrentStore, useVueTorrentStore } from '@/stores'

const props = defineProps<{
  guid: string
  sources: string[]
  files: File[]
  savePathEdited?: boolean
}>()

const { isOpened } = useDialog(props.guid)
const { t } = useI18nUtils()
const { mobile } = useDisplay({ mobileBreakpoint: 'md' })
const addTorrentStore = useAddTorrentStore()
const appStore = useAppStore()
const torrentStore = useTorrentStore()
const { expandContent } = storeToRefs(useVueTorrentStore())

const MAX_FETCH_RETRIES = 60

const STATUS_ICONS = {
  fetching: 'mdi-loading mdi-spin',
  ready: 'mdi-check-circle',
  error: 'mdi-alert-circle',
}

interface AddFailure {
  name: string
  reason: string
  priorities: boolean
}

function createSettings(): TorrentPreviewSettings {
  const params = toRaw(addTorrentStore.addTorrentParams)
  return {
    options: { ...toRaw(addTorrentStore.form) },
    params: { ...params, tags: params.tags && [...params.tags] },
    savePathEdited: props.savePathEdited ?? false,
  }
}

const inputs = shallowRef<TorrentPreviewInput[]>([
  ...props.files.map(file => createFileInput(file, createSettings())),
  ...props.sources.map(source => createLinkInput(source, createSettings())),
])
const activeId = ref(inputs.value[0]?.id)
const tab = ref<'options' | 'content'>('content')
const isAdding = ref(false)
let disposed = false
const fields = ref<InstanceType<typeof AddTorrentFields>>()

const activeInput = computed(() => inputs.value.find(input => input.id === activeId.value))

const selectItems = computed(() =>
  inputs.value.map((input, index) => ({
    title: inputLabel(input, index),
    value: input.id,
    props: { prependIcon: STATUS_ICONS[input.status] },
  }))
)

const canAddOne = computed(() => !isAdding.value && !!activeInput.value && hasValidCategory(activeInput.value) && (fields.value?.isCategoryValid ?? true))
const canAddAll = computed(() => !isAdding.value && inputs.value.length > 0 && inputs.value.every(hasValidCategory) && (fields.value?.isCategoryValid ?? true))

function hasValidCategory(input: TorrentPreviewInput) {
  return isValidCategoryName(input.params.category ?? '')
}

/** Prefers the reason sent by qBittorrent over the generic HTTP error message. */
function getErrorMessage(error: unknown): string {
  if (isAxiosError(error) && typeof error.response?.data === 'string' && error.response.data) {
    return error.response.data
  }
  return error instanceof Error ? error.message : String(error)
}

function inputLabel(input: TorrentPreviewInput, index: number): string {
  const name = input.metadata?.info.name || (input.type === 'file' ? input.torrentFile.name : getMagnetName(input.source))
  return name || t('dialogs.preview.input', { n: index + 1 })
}

function requestMetadata(input: TorrentPreviewInput) {
  return input.type === 'file' ? torrentStore.parseMetadata(input.torrentFile) : qbit.fetchMetadata(input.source)
}

async function pollMetadata(input: TorrentPreviewInput, run: number) {
  try {
    for (let retries = 0; run === input.run; retries++) {
      input.request = requestMetadata(input)
      const metadata = await input.request
      if (run !== input.run) return

      if (metadata) {
        input.metadata = metadata
        input.files = metadataToFileTreeSources(metadata)
        if (expandContent.value) input.tree.expandAll()
        input.status = 'ready'
        return
      }

      if (retries >= MAX_FETCH_RETRIES) throw new Error(t('dialogs.preview.timeout'))
      await new Promise(resolve => setTimeout(resolve, 1000))
    }
  } catch (error) {
    if (run !== input.run) return
    input.error = getErrorMessage(error)
    input.status = 'error'
  }
}

function startFetch(input: TorrentPreviewInput) {
  input.status = 'fetching'
  input.error = undefined
  void pollMetadata(input, ++input.run)
}

async function stopFetch(input: TorrentPreviewInput) {
  input.run++
  await input.request?.catch(() => {})
}

/** @since WebAPI >= v2.17.0 (qBittorrent 5.4.0) */
async function cancelLookup(input: TorrentPreviewInput) {
  if (input.type !== 'link' || !appStore.isWebApiVersionAtLeast('2.17.0')) return
  // Fails when there is nothing left to cancel.
  await qbit.cancelFetchMetadata(input.source).catch(() => {})
}

function hasChangedPriorities(input: TorrentPreviewInput) {
  if (input.status !== 'ready') return false
  const initial = new Map(metadataToFileTreeSources(input.metadata!).map(file => [file.index, file.priority]))
  return input.files.some(file => initial.get(file.index) !== file.priority)
}

async function submitInput(input: TorrentPreviewInput, priorities: boolean) {
  const payload = addTorrentStore.buildPayload(input.params, input.options)
  if (priorities) payload.filePriorities = buildFilePriorities(input.files)

  if (input.type === 'link') return torrentStore.addTorrents([], input.source, payload)
  if (!priorities) return torrentStore.addTorrents([input.torrentFile], '', payload)

  // Priorities cannot be sent along with an upload, so the server has to cache this very file again.
  const metadata = await torrentStore.parseMetadata(input.torrentFile)
  return torrentStore.addTorrents([], getMetadataInfohash(metadata), payload)
}

function removeInput(input: TorrentPreviewInput) {
  input.run++
  const index = inputs.value.indexOf(input)
  inputs.value = inputs.value.filter(other => other !== input)
  if (activeId.value === input.id) {
    activeId.value = inputs.value[Math.min(index, inputs.value.length - 1)]?.id
  }

  if (input.type === 'file') {
    const position = addTorrentStore.files.indexOf(input.torrentFile)
    addTorrentStore.files = addTorrentStore.files.filter((_, i) => i !== position)
  } else {
    const lines = addTorrentStore.urls.split('\n')
    const position = lines.findIndex(line => line.trim() === input.source)
    addTorrentStore.urls = lines.filter((line, i) => i !== position && line.trim() !== '').join('\n')
  }
}

async function addInput(input: TorrentPreviewInput): Promise<AddFailure | undefined> {
  const name = inputLabel(input, inputs.value.indexOf(input))
  await stopFetch(input)
  const priorities = hasChangedPriorities(input)

  try {
    await submitInput(input, priorities)
  } catch (error) {
    if (input.status === 'fetching' && !disposed) startFetch(input)
    return { name, priorities, reason: getErrorMessage(error) }
  }

  if (input.status !== 'ready') void cancelLookup(input)
  if (input.id === activeId.value) fields.value?.saveFields()
  removeInput(input)
}

function showFailures(failures: AddFailure[]) {
  toast.error(
    () =>
      h('div', [
        h('div', t('dialogs.preview.add_error', failures.length)),
        ...failures.map(({ name, reason, priorities }) =>
          h('div', { class: 'mt-2' }, t(priorities ? 'dialogs.preview.add_error_priorities' : 'dialogs.preview.add_error_item', { name, reason }))
        ),
      ]),
    { autoClose: false }
  )
}

async function addInputs(pending: TorrentPreviewInput[]) {
  isAdding.value = true
  const failures: AddFailure[] = []
  // One at a time: qBittorrent reports duplicates added in parallel as successful.
  for (const input of pending) {
    const failure = await addInput(input)
    if (failure) failures.push(failure)
  }
  isAdding.value = false

  if (failures.length > 0) {
    showFailures(failures)
  } else {
    toast.success(t('dialogs.preview.add_success', pending.length))
  }
  if (inputs.value.length === 0) close()
}

function addOne() {
  if (activeInput.value) void addInputs([activeInput.value])
}

function addAll() {
  void addInputs(inputs.value)
}

function close() {
  isOpened.value = false
}

function dispose() {
  if (disposed) return
  disposed = true
  for (const input of inputs.value) {
    void stopFetch(input).then(() => cancelLookup(input))
  }
}

inputs.value.forEach(startFetch)

// The component outlives the dialog for the duration of its closing transition.
watch(isOpened, opened => {
  if (!opened) dispose()
})
onUnmounted(dispose)
</script>

<template>
  <v-dialog v-model="isOpened" height="100%" scrollable :persistent="isAdding">
    <v-card>
      <v-card-title class="ios-margin">
        <v-toolbar color="transparent">
          <v-toolbar-title>{{ t('dialogs.preview.title') }}</v-toolbar-title>
          <v-btn icon="mdi-close" :disabled="isAdding" @click="close" />
        </v-toolbar>
      </v-card-title>

      <v-card-text class="preview-card-text">
        <div v-if="activeInput" :class="['preview-columns', { 'preview-columns--mobile': mobile }]">
          <div :class="['preview-side', { 'preview-side--collapsed': mobile && tab === 'content' }]">
            <v-select
              v-model="activeId"
              :items="selectItems"
              :label="t('dialogs.preview.select_input')"
              :prepend-inner-icon="STATUS_ICONS[activeInput.status]"
              :disabled="isAdding"
              variant="outlined"
              density="compact"
              hide-details
              class="mt-2 mb-4 preview-select" />

            <v-tabs v-if="mobile" v-model="tab" grow class="preview-tabs mb-2">
              <v-tab value="options">{{ t('dialogs.preview.tab.options') }}</v-tab>
              <v-tab value="content">{{ t('dialogs.preview.tab.content') }}</v-tab>
            </v-tabs>

            <div v-show="!mobile || tab === 'options'" :key="activeInput.id" :inert="isAdding || undefined" class="preview-options">
              <AddTorrentFields ref="fields" v-model:save-path-edited="activeInput.savePathEdited" :options="activeInput.options" :params="activeInput.params" />
            </div>
          </div>

          <div v-show="!mobile || tab === 'content'" :key="activeInput.id" :inert="isAdding || undefined" class="preview-content">
            <div v-if="activeInput.status === 'fetching'" class="d-flex align-center justify-center py-8">
              <v-progress-circular indeterminate color="accent" />
              <span class="ml-3">{{ t('dialogs.preview.fetching') }}</span>
            </div>
            <v-alert v-else-if="activeInput.status === 'error'" type="error" class="preview-error">
              <div>{{ t('dialogs.preview.error') }}</div>
              <div class="text-body-small">{{ activeInput.error }}</div>
              <template #append>
                <v-btn :text="t('dialogs.preview.retry')" variant="outlined" :disabled="isAdding" @click="startFetch(activeInput)" />
              </template>
            </v-alert>
            <template v-else>
              <TorrentMetadataPanel :metadata="activeInput.metadata!" :files="activeInput.files" class="preview-metadata mb-2" />
              <div class="preview-tree">
                <FileTree :tree="activeInput.tree" :show-progress="false" />
              </div>
            </template>
          </div>
        </div>
      </v-card-text>

      <!-- The dialog content would offset the fixed position of the menu anchor. -->
      <Teleport to="body">
        <div
          v-if="activeInput"
          class="preview-context-menu"
          :style="{ left: `${activeInput.tree.rightClickProperties.offset[0]}px`, top: `${activeInput.tree.rightClickProperties.offset[1]}px` }">
          <RightClickMenu v-model="activeInput.tree.rightClickProperties.isVisible" :menu-data="activeInput.menuData()" />
        </div>
      </Teleport>

      <v-card-actions class="mb-2">
        <v-spacer />
        <v-btn :text="t('dialogs.preview.add_one')" color="accent" variant="elevated" :disabled="!canAddOne" @click="addOne" />
        <v-btn :text="t('dialogs.preview.add_all')" color="accent" variant="tonal" :disabled="!canAddAll" :loading="isAdding" @click="addAll" />
        <v-btn :text="t('common.close')" variant="flat" :disabled="isAdding" @click="close" />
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

.preview-select,
.preview-tabs {
  flex: none;
}

.preview-columns {
  display: flex;
  flex: 1 1 0;
  gap: 24px;
  min-height: 0;
}

.preview-columns--mobile {
  flex-direction: column;
  gap: 0;
}

.preview-side,
.preview-content {
  display: flex;
  flex: 1 1 0;
  flex-direction: column;
  min-height: 0;
  min-width: 0;
}

.preview-side--collapsed {
  flex: none;
}

.preview-options[inert],
.preview-content[inert] {
  opacity: 0.5;
}

.preview-options {
  flex: 1 1 0;
  min-height: 0;
  overflow: hidden auto;
  padding: 8px 12px 0 0;
}

.preview-error,
.preview-metadata {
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
