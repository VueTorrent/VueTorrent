<script setup lang="ts" generic="T extends string | number | null">
import { vOnLongPress } from '@vueuse/components'
import { computed } from 'vue'
import ChipColorIcon from '@/components/Core/ChipColorIcon.vue'
import PinButton from '@/components/Core/PinButton.vue'
import { useI18nUtils } from '@/composables'
import { FilterState, FilterType } from '@/constants/vuetorrent'
import { arrayRemove, filterOutPinnedCopies, type PinnedSectionFlags, toSourceValue } from '@/helpers'
import type { ColoredItem } from '@/stores/chipColors'

type Item = PinnedSectionFlags<T> & {
  /** Shows a button to pin the item. */
  pin?: { pinned: boolean; toggle: () => void }
  title: string
  /** A number for pinned copies. */
  value: T | number
  /** Set when the value is implicitly included or excluded through `source`, e.g. a parent category. */
  inherited?: { state: FilterState.INCLUDED | FilterState.EXCLUDED; source: string }
  tooltip?: string
  /** The tag or category to show a colored icon for. An empty name only keeps the items aligned. */
  coloredItem?: ColoredItem
}

const props = defineProps<{
  title: string
  items: Item[]
  filterType?: FilterType
}>()

defineEmits<{
  disable: []
  toggleFilterType: []
}>()

const includeValues = defineModel<T[]>('include', { required: true })
const excludeValues = defineModel<T[]>('exclude', { required: true })

const { t } = useI18nUtils()

const filterCount = computed(() => includeValues.value.length + excludeValues.value.length)

/** The filtered value, which pinned copies hold apart from their own. */
function getFilterValue(item: Item) {
  return toSourceValue(props.items, item.value)
}

function getValueState(value: T) {
  if (includeValues.value.includes(value)) {
    return FilterState.INCLUDED
  } else if (excludeValues.value.includes(value)) {
    return FilterState.EXCLUDED
  } else {
    return FilterState.DISABLED
  }
}

function getInherited(item: Item) {
  return getValueState(getFilterValue(item)) === FilterState.DISABLED ? item.inherited : undefined
}

function getDisplayedState(item: Item) {
  const state = getValueState(getFilterValue(item))
  return state === FilterState.DISABLED ? (getInherited(item)?.state ?? state) : state
}

function getIcon(item: Item) {
  const inherited = getInherited(item) !== undefined

  switch (getDisplayedState(item)) {
    case FilterState.INCLUDED:
      return inherited ? 'mdi-plus-box-outline' : 'mdi-plus-box'
    case FilterState.EXCLUDED:
      return inherited ? 'mdi-minus-box-outline' : 'mdi-minus-box'
    case FilterState.DISABLED:
    default:
      return 'mdi-checkbox-blank-outline'
  }
}

function getClassColor(item: Item) {
  switch (getDisplayedState(item)) {
    case FilterState.INCLUDED:
      return 'text-green'
    case FilterState.EXCLUDED:
      return 'text-red'
    default:
      return undefined
  }
}

function getInheritedLabel(item: Item) {
  const inherited = getInherited(item)
  if (!inherited) return undefined
  return t(inherited.state === FilterState.INCLUDED ? 'navbar.side.filters.inherited.include' : 'navbar.side.filters.inherited.exclude', { name: inherited.source })
}

function toggleValue(value: T) {
  switch (getValueState(value)) {
    case FilterState.INCLUDED:
      // Switch to excluded
      arrayRemove(includeValues.value, value)
      excludeValues.value.push(value)
      break
    case FilterState.EXCLUDED:
      // Switch to disabled
      arrayRemove(excludeValues.value, value)
      break
    case FilterState.DISABLED:
    default:
      // Switch to included
      includeValues.value.push(value)
  }
}

function disableFilter(value: T) {
  arrayRemove(includeValues.value, value)
  arrayRemove(excludeValues.value, value)
}

/** The autocomplete changes its selection with the keyboard (Backspace, Delete, Enter). The clicks are handled by `toggleValue`. */
function onSelectionChange(values: (T | number)[]) {
  const selected = [...includeValues.value, ...excludeValues.value]

  selected.filter(value => !values.includes(value)).forEach(disableFilter)
  values.filter(value => !selected.some(other => other === value)).forEach(value => toggleValue(toSourceValue(props.items, value)))
}
</script>

<template>
  <v-list-item class="px-0 pb-3">
    <v-list-item-title class="px-0 ml-1 text-body-large">
      {{ title }}
    </v-list-item-title>

    <v-autocomplete
      :model-value="[...includeValues, ...excludeValues]"
      :items="items"
      :custom-filter="filterOutPinnedCopies"
      :placeholder="t('navbar.side.filters.disabled')"
      bg-color="secondary"
      :class="['text-accent pt-1', { 'has-color-icons': items.some(item => item.coloredItem?.name) }]"
      density="compact"
      hide-details
      multiple
      variant="solo"
      @update:model-value="onSelectionChange">
      <template v-if="filterType !== undefined" #prepend>
        <v-tooltip location="right" :text="t(filterType === FilterType.CONJUNCTIVE ? 'constants.filter_type.conjunctive' : 'constants.filter_type.disjunctive')">
          <template #activator="{ props: tooltipProps }">
            <button
              v-bind="tooltipProps"
              type="button"
              class="filter-type-button"
              :aria-label="`${title}: ${t('constants.filter_type.conjunctive')}`"
              :aria-pressed="filterType === FilterType.CONJUNCTIVE"
              @keydown.enter.stop
              @click.stop="$emit('toggleFilterType')">
              <v-icon :icon="filterType === FilterType.CONJUNCTIVE ? 'mdi-set-center' : 'mdi-set-all'" aria-hidden="true" />
            </button>
          </template>
        </v-tooltip>
      </template>
      <template #prepend-item>
        <v-list-item :title="t('common.disable')" @click="$emit('disable')" />
        <v-divider />
      </template>
      <template #selection="{ item, index }">
        <span v-if="index === 0 && filterCount === 1" class="text-nowrap-hide text-accent">
          <ChipColorIcon v-if="item.coloredItem?.name" v-bind="item.coloredItem" size="small" class="mr-1" />
          {{ item.title }}
        </span>
        <span v-else-if="index === 0" class="text-nowrap-hide text-accent">
          {{ t('navbar.side.filters.activeFilter', filterCount) }}
        </span>
      </template>
      <template #item="{ item, props: itemProps }">
        <v-divider v-if="item.isFirstPinned" thickness="3" />
        <v-list-item
          v-on-long-press="() => disableFilter(getFilterValue(item))"
          v-bind="{ ...itemProps, onClick: undefined }"
          data-custom-context-menu
          :class="[getClassColor(item), { 'inherited-state': getInherited(item) }]"
          @click="toggleValue(getFilterValue(item))"
          @contextmenu="disableFilter(getFilterValue(item))">
          <template #prepend>
            <v-icon :icon="getIcon(item)" :title="getInheritedLabel(item)" :aria-label="getInheritedLabel(item)" />
            <ChipColorIcon v-if="item.coloredItem" v-bind="item.coloredItem" :class="['ml-2', { 'color-icon-placeholder': !item.coloredItem.name }]" />
          </template>
          <template #title>
            {{ item.title }}
            <v-tooltip v-if="item.tooltip" activator="parent" location="right" :text="item.tooltip" />
          </template>
          <template v-if="item.pin" #append>
            <PinButton :pinned="item.pin.pinned" @toggle="item.pin.toggle()" />
          </template>
        </v-list-item>
        <v-divider v-if="item.isLastPinned" thickness="3" />
      </template>
    </v-autocomplete>
  </v-list-item>
</template>

<style lang="scss" scoped>
.filter-type-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
}

.filter-type-button:focus-visible {
  outline: 2px solid rgb(var(--v-theme-on-secondary));
  outline-offset: 2px;
}

// The icon would otherwise push the input onto a second line and make the field taller.
.has-color-icons {
  :deep(.v-field__input) {
    flex-wrap: nowrap;
  }

  :deep(.v-autocomplete__selection) {
    min-width: 0;
    max-width: 100%;
  }

  :deep(.v-field__input input) {
    flex-basis: 0;
    min-width: 0;
  }
}

.color-icon-placeholder {
  visibility: hidden;
}

.inherited-state {
  opacity: 0.85;
}

.text-nowrap-hide {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
</style>
