<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { sortPathSuggestions, UseServerPathTextBrowserReturn, useI18nUtils } from '@/composables'
import { nearestDirectory, stripTrailingSeparator } from '@/helpers'

const props = withDefaults(
  defineProps<{
    title: string
    historyItems: readonly string[]
    browser: UseServerPathTextBrowserReturn
    disabled?: boolean
  }>(),
  { disabled: false }
)
const modelValue = defineModel<string | undefined>({ required: true })

const { t } = useI18nUtils()

const { isWindows, path, directories, files, isLoading, updateDirContent, updateDirContentNow, confirmSelection } = props.browser
const filteredSortedItems = computed(() => {
  const value = modelValue.value ?? ''
  // The previous listing stays around until the debounced fetch of the typed folder.
  const isListed = path.value === nearestDirectory(value)
  return sortPathSuggestions(value, isListed ? directories.value : new Set(), isListed ? files.value : [], props.historyItems, isWindows.value)
})

// `v-combobox`'s menu visibility is not made for constant updates (like the directory content fetches), so it is done manually.
const menuOpen = ref(false)
const comboboxRef = ref<HTMLInputElement & { isFocused: boolean; $el: HTMLElement }>()
const isFieldFocused = computed(() => comboboxRef.value?.isFocused ?? false)
const hasAnythingToShow = computed(() => filteredSortedItems.value.length > 0 || isLoading.value)

watch(isFieldFocused, focused => {
  menuOpen.value = focused

  // Also fetch on focus (e.g. if the field is pre-filled).
  if (focused) void updateDirContentNow(modelValue.value ?? '')
})
watch(hasAnythingToShow, show => {
  if (isFieldFocused.value && show) menuOpen.value = true
})

// Force close the menu by parent (e.g. in file explorer).
let keepMenuClosed = false
function closeMenu() {
  keepMenuClosed = true
  menuOpen.value = false
}
watch(menuOpen, open => {
  if (open && keepMenuClosed) menuOpen.value = false
})
watch(isFieldFocused, focused => {
  if (!focused) keepMenuClosed = false
})

// Disable `v-combobox`'s "open the menu on Enter".
let menuWasOpenBeforeEnter = false
function onCaptureKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter') menuWasOpenBeforeEnter = menuOpen.value
  else keepMenuClosed = false
}
function onCapturePointerdown() {
  // End forced menu closure on clicking.
  keepMenuClosed = false
}
onMounted(() => {
  comboboxRef.value?.$el.addEventListener('keydown', onCaptureKeydown, true)
  comboboxRef.value?.$el.addEventListener('pointerdown', onCapturePointerdown, true)
})
onBeforeUnmount(() => {
  comboboxRef.value?.$el.removeEventListener('keydown', onCaptureKeydown, true)
  comboboxRef.value?.$el.removeEventListener('pointerdown', onCapturePointerdown, true)
})
const emit = defineEmits<{ keydown: [KeyboardEvent]; select: [string] }>()

// `v-combobox` does not emit anything when the selected value already equals to
// the typed value -- selecting a directory should still add the trailing `/`.
function confirmTypedValue(event: KeyboardEvent) {
  if (modelValue.value) {
    const confirmedValue = confirmSelection(modelValue.value)
    modelValue.value = confirmedValue
    void updateDirContentNow(confirmedValue)
    emit('select', confirmedValue)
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
  // Must be checked first: the fetches triggered below clear the known directories.
  const isDirectory = directories.value.has(stripTrailingSeparator(value))
  const confirmedValue = confirmSelection(value)
  modelValue.value = confirmedValue
  void updateDirContentNow(confirmedValue)
  emit('select', confirmedValue)
  if (!isDirectory) menuOpen.value = false

  // The clicked list item may get replaced on next server directory content fetch.
  comboboxRef.value?.focus()
}

defineExpose({
  focus: () => comboboxRef.value?.focus(),
  closeMenu,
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
    :disabled="disabled"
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
      <v-list-item v-if="isLoading" disabled>
        <template #prepend>
          <v-progress-circular size="24" width="3" indeterminate />
        </template>
      </v-list-item>
      <v-list-item v-else>
        {{ t('common.noSuggestions') }}
      </v-list-item>
    </template>
    <template #append-item>
      <v-list-item v-if="isLoading && filteredSortedItems.length > 0" disabled>
        <template #prepend>
          <v-progress-circular size="24" width="3" indeterminate />
        </template>
      </v-list-item>
    </template>
  </v-combobox>
</template>
