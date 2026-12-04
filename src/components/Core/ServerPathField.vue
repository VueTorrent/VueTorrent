<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { sortPathSuggestions, useI18nUtils, useTextServerPathBrowser } from '@/composables'
import { HistoryKey, PathSelectionMode } from '@/constants/vuetorrent'
import { stripTrailingSeparator } from '@/helpers'
import { useHistoryStore } from '@/stores'

const props = defineProps<{
  title: string
  historyKey: HistoryKey
  mode: PathSelectionMode
}>()
const modelValue = defineModel<string | undefined>({ required: true })

const { t } = useI18nUtils()

const historyStore = useHistoryStore()
const historyItems = computed(() => historyStore.getHistory(props.historyKey))
const { directories, files, isFetchingServerItems, updateDirContent, updateDirContentNow, confirmSelection } = useTextServerPathBrowser(() => props.mode)

const filteredSortedItems = computed(() => sortPathSuggestions(modelValue.value ?? '', directories.value, files.value, historyItems.value))

// `v-combobox`'s menu visibility is not made for constant updates (like the directory content fetches), so it is done manually.
const menuOpen = ref(false)
const comboboxRef = ref<HTMLInputElement & { isFocused: boolean; $el: HTMLElement }>()
const isFieldFocused = computed(() => comboboxRef.value?.isFocused ?? false)
const hasAnythingToShow = computed(() => filteredSortedItems.value.length > 0 || isFetchingServerItems.value)

watch(isFieldFocused, focused => {
  menuOpen.value = focused

  // Also fetch on focus (e.g. if the field is pre-filled).
  if (focused) void updateDirContentNow(modelValue.value ?? '')
})
watch(hasAnythingToShow, show => {
  if (isFieldFocused.value && show) menuOpen.value = true
})

// Disable `v-combobox`'s "open the menu on Enter".
let menuWasOpenBeforeEnter = false
function onCaptureKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter') menuWasOpenBeforeEnter = menuOpen.value
}
onMounted(() => comboboxRef.value?.$el.addEventListener('keydown', onCaptureKeydown, true))
onBeforeUnmount(() => comboboxRef.value?.$el.removeEventListener('keydown', onCaptureKeydown, true))
const emit = defineEmits<{ keydown: [KeyboardEvent] }>()

// `v-combobox` does not emit anything when the selected value already equals to
// the typed value -- selecting a directory should still add the trailing `/`.
function confirmTypedValue(event: KeyboardEvent) {
  if (modelValue.value) {
    modelValue.value = confirmSelection(modelValue.value)
  }

  menuOpen.value = false

  if (menuWasOpenBeforeEnter) {
    // Do not submit a containing form on Enter.
    event.stopPropagation()
  } else {
    emit('keydown', event)
  }
}

function selectItem(value: string) {
  const confirmedValue = confirmSelection(value)
  modelValue.value = confirmedValue
  void updateDirContentNow(confirmedValue)
  if (!directories.value.has(stripTrailingSeparator(value))) menuOpen.value = false

  // The clicked list item may get replaced on next server directory content fetch.
  comboboxRef.value?.focus()
}

defineExpose({
  saveValueToHistory: () => {
    historyStore.pushValueToHistory(props.historyKey, modelValue.value ?? '')
  },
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
    :hide-no-data="false"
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
    <template #item="{ item, props: itemProps }">
      <v-list-item v-bind="itemProps" @click="selectItem(item)" />
    </template>
    <template #no-data>
      <v-list-item v-if="isFetchingServerItems" disabled>
        <template #prepend>
          <v-progress-circular size="24" width="3" indeterminate />
        </template>
      </v-list-item>
      <v-list-item v-else>
        {{ t('common.noSuggestions') }}
      </v-list-item>
    </template>
    <template #append-item>
      <v-list-item v-if="isFetchingServerItems && filteredSortedItems.length > 0" disabled>
        <template #prepend>
          <v-progress-circular size="24" width="3" indeterminate />
        </template>
      </v-list-item>
    </template>
  </v-combobox>
</template>
