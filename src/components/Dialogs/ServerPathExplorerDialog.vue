<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import ServerPathExplorerTable from './ServerPathExplorerTable.vue'
import ServerPathFieldInput from '@/components/Core/ServerPathFieldInput.vue'
import { useDialog, useI18nUtils, useServerDirectoryFetcher, useServerPathTextBrowser, useServerPathVisualBrowser } from '@/composables'
import { isDirEntry, type FsEntry } from '@/composables/ServerDirectoryFetcher'
import { HistoryKey, PathNavigationDirection, PathSelectionMode } from '@/constants/vuetorrent'
import { basename, joinPath, stripTrailingSeparator, withTrailingSeparator } from '@/helpers'
import { useAppStore, useHistoryStore } from '@/stores'

const props = defineProps<{
  guid: string
  initialPath?: string
  mode: PathSelectionMode
  historyKey: HistoryKey
}>()
const emit = defineEmits<{ confirm: [string] }>()

const { t } = useI18nUtils()
const { isOpened } = useDialog(props.guid)
const appStore = useAppStore()
const historyStore = useHistoryStore()
const historyItems = computed(() => historyStore.getHistory(props.historyKey))

// Navigation.
const fetcher = useServerDirectoryFetcher(
  () => props.mode,
  () => appStore.usesQbit52
)
const textBrowser = useServerPathTextBrowser(fetcher)
const { currentPath, entries, isLoading, error, canNavigate, navigateTo, navigate, typedPath, submitTypedPath, separator } = useServerPathVisualBrowser(props.initialPath, fetcher)

const typedPathInput = ref<InstanceType<typeof ServerPathFieldInput>>()

// Selection.
const selectedName = ref<string | null>(null)
const selectedEntry = computed<FsEntry | null>(() => entries.value.find(e => e.name === selectedName.value) ?? null)

// When the path does not end with a `/` (e.g. `/home/user/file`), select the
// last portion of the path (select `file` in this example) once the parent
// directory is fetched. In directory mode the explorer opens inside the
// initial directory instead, so there is nothing to pre-select.
let pendingSelectionPath: string | undefined = props.mode === PathSelectionMode.DIRECTORY ? undefined : props.initialPath
watch(
  currentPath,
  () => {
    selectedName.value = basename(pendingSelectionPath) || null
    pendingSelectionPath = undefined
  },
  { immediate: true }
)

function pathForEntry(entry: FsEntry | null): string {
  if (entry === null) {
    switch (props.mode) {
      case PathSelectionMode.FILE:
        // The user must select a file.
        return ''
      case PathSelectionMode.DIRECTORY:
      case PathSelectionMode.ANY:
        // Submit the browsed directory when nothing selected.
        return currentPath.value
    }
  }

  const selectedIsDirectory = isDirEntry(entry)
  const joinedPath = joinPath(currentPath.value, entry.name, separator.value)
  const selectedPath = selectedIsDirectory ? withTrailingSeparator(joinedPath, separator.value) : stripTrailingSeparator(joinedPath)
  switch (props.mode) {
    case PathSelectionMode.FILE:
      if (selectedIsDirectory) return ''
      return selectedPath
    case PathSelectionMode.DIRECTORY:
      if (!selectedIsDirectory) return ''
      return selectedPath
    case PathSelectionMode.ANY:
      return selectedPath
  }
}

const pathToSubmit = computed(() => pathForEntry(selectedEntry.value))
const confirmDisabled = computed(() => pathToSubmit.value === '')

function confirm() {
  emit('confirm', pathToSubmit.value)
  isOpened.value = false
}

/** On double-click of a file/directory. */
function activateEntry(entry: FsEntry) {
  if (isDirEntry(entry)) {
    navigateTo(joinPath(currentPath.value, entry.name, separator.value))
    return
  }

  selectedName.value = entry.name
  if (pathForEntry(entry) !== '') confirm()
}

function resolveSelection(value: string) {
  pendingSelectionPath = value.trim()
  // An entry is picked: the path is about to be rewritten to its directory, so keep the suggestions hidden.
  if (basename(pendingSelectionPath)) typedPathInput.value?.closeMenu()
  const pathBeforeSubmit = currentPath.value
  submitTypedPath()
  if (currentPath.value === pathBeforeSubmit) {
    // Submitting didn't trigger navigation (e.g. the path is within the
    // directory we're already browsing), so the watch(currentPath) above won't
    // fire for this -- resolve directly.
    selectedName.value = basename(pendingSelectionPath) || null
    pendingSelectionPath = undefined
  }
}

function onPathConfirmed(value: string) {
  resolveSelection(value)
}

function onTypedPathKeydown(event: KeyboardEvent) {
  // Enter here means "navigate", not "confirm dialog".
  event.stopPropagation()
}

function handleKeyboardShortcut(e: KeyboardEvent) {
  if (e.key !== 'Enter' || confirmDisabled.value) return

  // Let focused buttons/links/form controls handle their own Enter behavior.
  if (e.target instanceof Element && e.target.closest('button, a[href], input, textarea, select')) return

  e.preventDefault()
  confirm()
}

onMounted(() => document.addEventListener('keydown', handleKeyboardShortcut))
onUnmounted(() => document.removeEventListener('keydown', handleKeyboardShortcut))

const errorMessageKey = computed(() => {
  switch (error.value) {
    case 'unsupported-version':
      return 'dialogs.serverPathExplorer.error.unsupportedVersion'
    case 'not-found':
      return 'dialogs.serverPathExplorer.error.notFound'
    case 'unknown':
      return 'dialogs.serverPathExplorer.error.unknown'
    default:
      return null
  }
})
</script>

<template>
  <v-dialog v-model="isOpened" content-class="h-75" scrollable>
    <v-card>
      <v-card-title class="ios-margin">
        <v-toolbar color="transparent">
          <v-btn
            icon="mdi-arrow-left"
            :disabled="!canNavigate(PathNavigationDirection.BACK)"
            :title="t('dialogs.serverPathExplorer.navigation.back')"
            @click="navigate(PathNavigationDirection.BACK)" />
          <v-btn
            icon="mdi-arrow-right"
            :disabled="!canNavigate(PathNavigationDirection.FORWARD)"
            :title="t('dialogs.serverPathExplorer.navigation.forward')"
            @click="navigate(PathNavigationDirection.FORWARD)" />
          <v-btn
            icon="mdi-arrow-up"
            :disabled="!canNavigate(PathNavigationDirection.UP)"
            :title="t('dialogs.serverPathExplorer.navigation.up')"
            @click="navigate(PathNavigationDirection.UP)" />
          <v-btn
            icon="mdi-slash-forward"
            :disabled="!canNavigate(PathNavigationDirection.ROOT)"
            :title="t('dialogs.serverPathExplorer.navigation.root')"
            @click="navigate(PathNavigationDirection.ROOT)" />
          <ServerPathFieldInput
            ref="typedPathInput"
            v-model="typedPath"
            class="mx-2"
            density="compact"
            hide-details
            :title="t('dialogs.serverPathExplorer.typedPath')"
            :history-items="historyItems"
            :browser="textBrowser"
            @keydown="onTypedPathKeydown"
            @select="onPathConfirmed" />
          <v-btn icon="mdi-close" :title="t('common.close')" @click="isOpened = false" />
        </v-toolbar>
      </v-card-title>

      <v-card-text class="vt-explorer-card-text">
        <v-alert v-if="errorMessageKey" type="warning" density="compact" :text="t(errorMessageKey)" class="mb-2 vt-explorer-alert" />

        <ServerPathExplorerTable v-model="selectedName" :entries="entries" :is-loading="isLoading" @activate-entry="activateEntry" />
      </v-card-text>

      <v-card-actions>
        <v-text-field class="mx-2 flex-grow-1" density="compact" disabled hide-details :label="t('dialogs.serverPathExplorer.selectedPath')" :model-value="pathToSubmit" />
        <v-btn @click="isOpened = false">{{ t('common.cancel') }}</v-btn>
        <v-btn color="accent" :disabled="confirmDisabled" @click="confirm">{{ t('common.ok') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.vt-explorer-card-text {
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.vt-explorer-alert {
  flex: none;
}
</style>
