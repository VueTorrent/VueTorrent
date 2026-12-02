<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useTextPathBrowser } from '@/composables'
import { HistoryKey, PathSelectionMode } from '@/constants/vuetorrent'
import { stripTrailingSeparator } from '@/helpers'
import { useHistoryStore } from '@/stores'

const props = defineProps<{
  title: string
  historyKey: HistoryKey
  mode: PathSelectionMode
}>()

// Explicitely disable Vue from merging this with the containing component.
const emit = defineEmits<{ keydown: [KeyboardEvent] }>()

const modelValue = defineModel<string | undefined>({ required: true })

const historyStore = useHistoryStore()
const comboboxRef = ref<HTMLInputElement & { isFocused: boolean }>()

const historyItems = computed(() => historyStore.getHistory(props.historyKey))

const { serverItems, directories, isFetchingServerItems, updateDirContent, updateDirContentNow, confirmSelection } = useTextPathBrowser(() => props.mode)

/** Merge paths with/without trailing separators (e.g. `/home` and `/home/` are the same). */
function mergePaths(items: string[]): string[] {
  const itemsByKey = new Map<string, string>()
  for (const item of items) {
    const key = stripTrailingSeparator(item)
    const preferred = itemsByKey.get(key)
    if (preferred === undefined || (preferred !== key && item === key)) {
      itemsByKey.set(key, item)
    }
  }
  return [...itemsByKey.values()]
}

const filteredSortedItems = computed(() => {
  const merged = mergePaths([...historyItems.value, ...serverItems.value])

  const query = (modelValue.value ?? '').toLocaleLowerCase()
  const matches = query ? merged.filter(item => item.toLocaleLowerCase().includes(query)) : merged

  return matches.sort((a, b) => Number(directories.value.has(b)) - Number(directories.value.has(a)))
})

const menuOpen = ref(false)
const isFieldFocused = computed(() => comboboxRef.value?.isFocused ?? false)
const hasAnythingToShow = computed(() => filteredSortedItems.value.length > 0 || isFetchingServerItems.value)

// `v-combobox`'s visibility is not made for constant updates (like the directory
// content fetches), so it is done manually.
watch(isFieldFocused, focused => {
  menuOpen.value = focused && hasAnythingToShow.value

  // Also fetch on focus (e.g. if the field is pre-filled).
  if (focused) void updateDirContentNow(modelValue.value ?? '')
})
watch(hasAnythingToShow, show => {
  if (isFieldFocused.value) menuOpen.value = show
})

function saveValueToHistory() {
  historyStore.pushValueToHistory(props.historyKey, modelValue.value ?? '')
}

function selectItem(value: string) {
  const confirmedValue = confirmSelection(value)
  modelValue.value = confirmedValue
  void updateDirContentNow(confirmedValue)
}

// `v-combobox` does not emit anything when the selected value already equals to
// the typed value -- selecting a directory should still add the trailing `/`.
function confirmTypedValue(event: KeyboardEvent) {
  if (modelValue.value) {
    selectItem(modelValue.value)
  }

  // Do not accidentally submit a containing form.
  if (menuOpen.value) {
    event.preventDefault()
    event.stopPropagation()
  } else {
    emit('keydown', event)
  }
}

defineExpose({
  saveValueToHistory,
  focus: () => comboboxRef.value?.focus(),
})
</script>

<template>
  <v-combobox
    ref="comboboxRef"
    v-model="modelValue"
    v-model:menu="menuOpen"
    :items="filteredSortedItems"
    :label="title"
    :hide-no-data="!isFetchingServerItems"
    no-filter
    :menu-props="{ closeOnContentClick: false }"
    @update:search="updateDirContent"
    @keydown.enter="confirmTypedValue">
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
    <template #no-data />
    <template #item="{ item, props: itemProps }">
      <v-list-item v-bind="itemProps" @click="selectItem(item)" />
    </template>
    <template #append-item>
      <v-list-item v-if="isFetchingServerItems" disabled>
        <template #prepend>
          <v-progress-circular size="24" width="3" indeterminate />
        </template>
      </v-list-item>
    </template>
  </v-combobox>
</template>
