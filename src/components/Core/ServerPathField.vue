<script setup lang="ts">
import { computed, defineAsyncComponent, ref } from 'vue'
import ServerPathFieldInput from './ServerPathFieldInput.vue'
import { useServerDirectoryFetcher, useServerPathTextBrowser } from '@/composables'
import { HistoryKey, PathSelectionMode } from '@/constants/vuetorrent'
import { useAppStore, useDialogStore, useHistoryStore } from '@/stores'

const props = withDefaults(
  defineProps<{
    title: string
    historyKey: HistoryKey
    mode: PathSelectionMode
    showExplorerButton?: boolean
    disabled?: boolean
  }>(),
  { showExplorerButton: true, disabled: false }
)
const modelValue = defineModel<string | undefined>({ required: true })
const emit = defineEmits<{ keydown: [KeyboardEvent] }>()

const appStore = useAppStore()
const dialogStore = useDialogStore()
const historyStore = useHistoryStore()
const historyItems = computed(() => historyStore.getHistory(props.historyKey))
const fetcher = useServerDirectoryFetcher(() => props.mode)
const browser = useServerPathTextBrowser(fetcher)
const inputRef = ref<InstanceType<typeof ServerPathFieldInput>>()

function openExplorer() {
  dialogStore.createDialog(
    defineAsyncComponent(() => import('@/components/Dialogs/ServerPathExplorerDialog.vue')),
    {
      initialPath: modelValue.value || undefined,
      mode: props.mode,
      historyKey: props.historyKey,
      onConfirm: (path: string) => {
        modelValue.value = path
      },
    }
  )
}

defineExpose({
  saveValueToHistory: () => {
    historyStore.pushValueToHistory(props.historyKey, modelValue.value ?? '')
  },
  focus: () => inputRef.value?.focus(),
})
</script>

<template>
  <ServerPathFieldInput ref="inputRef" v-model="modelValue" :title="title" :history-items="historyItems" :browser="browser" :disabled="disabled" @keydown="emit('keydown', $event)">
    <template #prepend="slotProps">
      <slot name="prepend" v-bind="slotProps" />
    </template>
    <template #append="slotProps">
      <slot name="append" v-bind="slotProps" />
    </template>
    <template #append-inner="slotProps">
      <slot name="append-inner" v-bind="slotProps" />
      <v-btn v-if="appStore.usesQbit5 && showExplorerButton" icon="mdi-folder" size="small" variant="text" :disabled="disabled" @mousedown.stop @click="openExplorer" />
    </template>
    <template #prepend-inner="slotProps">
      <slot name="prepend-inner" v-bind="slotProps" />
    </template>
  </ServerPathFieldInput>
</template>
