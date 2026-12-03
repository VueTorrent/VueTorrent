<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18nUtils, useTextPathBrowser } from '@/composables'
import { HistoryKey, PathSelectionMode } from '@/constants/vuetorrent'
import { nearestDirectory, stripTrailingSeparator } from '@/helpers'
import { useHistoryStore } from '@/stores'

const props = defineProps<{
  title: string
  historyKey: HistoryKey
  mode: PathSelectionMode
}>()

const { t } = useI18nUtils()
const historyStore = useHistoryStore()

const modelValue = defineModel<string | undefined>({ required: true })
const comboboxRef = ref<HTMLInputElement & { isFocused: boolean; $el: HTMLElement }>()

const historyItems = computed(() => historyStore.getHistory(props.historyKey))
const {
  serverItems, directories, isFetchingServerItems, updateDirContent, updateDirContentNow, confirmSelection
} = useTextPathBrowser(() => props.mode)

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

function looksLikeDirectory(item: string): boolean {
  if (directories.value.has(item)) return true

  const stripped = stripTrailingSeparator(item)
  return [...directories.value].some(dir => {
    const strippedDir = stripTrailingSeparator(dir)
    return stripped.startsWith(strippedDir + '/') || stripped.startsWith(strippedDir + '\\')
  })
}

const filteredSortedItems = computed(() => {
  const merged = mergePaths([...historyItems.value, ...serverItems.value])

  const query = (modelValue.value ?? '').toLocaleLowerCase()
  const matches = query ? merged.filter(item => item.toLocaleLowerCase().includes(query)) : merged

  // Hide the currently browsed directory.
  const currentDir = stripTrailingSeparator(nearestDirectory(modelValue.value))
  const withoutCurrentDir = currentDir ? matches.filter(item => stripTrailingSeparator(item) !== currentDir) : matches

  // First sorted directories and then sorted files
  return withoutCurrentDir.sort((a, b) => {
    const typeDiff = Number(looksLikeDirectory(b)) - Number(looksLikeDirectory(a))
    if (typeDiff !== 0) return typeDiff
    return stripTrailingSeparator(a).localeCompare(stripTrailingSeparator(b))
  })
})

// `v-combobox`'s visibility is not made for constant updates (like the directory content fetches), so it is done manually.
const menuOpen = ref(false)
const isFieldFocused = computed(() => comboboxRef.value?.isFocused ?? false)
const hasAnythingToShow = computed(() => filteredSortedItems.value.length > 0 || isFetchingServerItems.value)

// Explicitely disable Vue from merging a parent's `@keydown` onto `v-combobox`'s own input.
const emit = defineEmits<{ keydown: [KeyboardEvent] }>()

watch(isFieldFocused, focused => {
  menuOpen.value = focused

  // Also fetch on focus (e.g. if the field is pre-filled).
  if (focused) void updateDirContentNow(modelValue.value ?? '')
})
watch(hasAnythingToShow, show => {
  if (isFieldFocused.value && show) menuOpen.value = true
})

function selectItem(value: string) {
  const confirmedValue = confirmSelection(value)
  modelValue.value = confirmedValue
  void updateDirContentNow(confirmedValue)
  if (!directories.value.has(value)) menuOpen.value = false

  // The clicked list item may get replaced on next server directory content fetch.
  comboboxRef.value?.focus()
}

// Disable Disable `v-combobox`'s "open the menu on Enter".
let menuWasOpenBeforeEnter = false
function onCaptureKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter') menuWasOpenBeforeEnter = menuOpen.value
}
onMounted(() => comboboxRef.value?.$el.addEventListener('keydown', onCaptureKeydown, true))
onBeforeUnmount(() => comboboxRef.value?.$el.removeEventListener('keydown', onCaptureKeydown, true))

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
