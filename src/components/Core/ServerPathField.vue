<script setup lang="ts">
import { computed, ref } from 'vue'
import ServerPathFieldInput from './ServerPathFieldInput.vue'
import { useDirectoryContentLoader, useTextServerPathBrowser } from '@/composables'
import { HistoryKey, PathSelectionMode } from '@/constants/vuetorrent'
import { useHistoryStore } from '@/stores'

const props = defineProps<{
  title: string
  historyKey: HistoryKey
  mode: PathSelectionMode
}>()
const modelValue = defineModel<string | undefined>({ required: true })
const emit = defineEmits<{ keydown: [KeyboardEvent] }>()

const historyStore = useHistoryStore()
const historyItems = computed(() => historyStore.getHistory(props.historyKey))
const loader = useDirectoryContentLoader(() => props.mode)
const browser = useTextServerPathBrowser(loader)
const inputRef = ref<InstanceType<typeof ServerPathFieldInput>>()

defineExpose({
  saveValueToHistory: () => {
    historyStore.pushValueToHistory(props.historyKey, modelValue.value ?? '')
  },
  focus: () => inputRef.value?.focus(),
})
</script>

<template>
  <ServerPathFieldInput ref="inputRef" v-model="modelValue" :title="title" :history-items="historyItems" :browser="browser" @keydown="emit('keydown', $event)">
    <template #prepend="slotProps">
      <slot name="prepend" v-bind="slotProps" />
    </template>
    <template #append="slotProps">
      <slot name="append" v-bind="slotProps" />
    </template>
    <template #append-inner="slotProps">
      <slot name="append-inner" v-bind="slotProps" />
    </template>
    <template #prepend-inner="slotProps">
      <slot name="prepend-inner" v-bind="slotProps" />
    </template>
  </ServerPathFieldInput>
</template>
