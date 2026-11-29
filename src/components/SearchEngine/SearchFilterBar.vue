<script setup lang="ts">
import { useDebounceFn } from '@vueuse/core'
import { storeToRefs } from 'pinia'
import { computed, ref, watch } from 'vue'
import type { Ref } from 'vue'
import SearchRangeFilterDialog from '@/components/Dialogs/SearchRangeFilterDialog.vue'
import { useI18nUtils, useNumberFormatter } from '@/composables'
import { useVueTorrentStore } from '@/stores'
import { DEFAULT_SEEDS_MAX, DEFAULT_SEEDS_MIN, defaultSizeMax, SearchFilters, SearchResult } from '@/types/vuetorrent'

const props = defineProps<{ results: SearchResult[] }>()
const filters = defineModel<SearchFilters>('filters', { required: true })

const { t } = useI18nUtils()
const { formatData } = useNumberFormatter()
const { useBinarySize } = storeToRefs(useVueTorrentStore())

const seedsBounds = computed<[number, number]>(() => {
  if (!props.results.length) return [DEFAULT_SEEDS_MIN, DEFAULT_SEEDS_MAX]
  const seeds = props.results.map(result => result.nbSeeders)
  return [Math.min(...seeds), Math.max(...seeds)]
})

const sizeBounds = computed<[number, number]>(() => {
  if (!props.results.length) return [0, defaultSizeMax(useBinarySize.value)]
  const sizes = props.results.map(result => result.fileSize)
  return [Math.min(...sizes), Math.max(...sizes)]
})

const seedsFocused = ref(false)
const sizeFocused = ref(false)

/** Disables automatic updates of slider bounds when focused (being interacted with) to avoid stutter. */
function useDisplayedBounds(bounds: () => [number, number], focused: () => boolean) {
  const displayed: Ref<[number, number]> = ref(bounds())
  function sync() {
    displayed.value = bounds()
  }

  watch(bounds, newBounds => {
    if (!focused()) displayed.value = newBounds
  })
  watch(focused, isFocused => {
    if (!isFocused) sync()
  })

  return { displayed, sync }
}

const { displayed: displayedSeedsBounds, sync: syncSeedsBounds } = useDisplayedBounds(
  () => seedsBounds.value,
  () => seedsFocused.value
)
const { displayed: displayedSizeBounds, sync: syncSizeBounds } = useDisplayedBounds(
  () => sizeBounds.value,
  () => sizeFocused.value
)

/** Keeps a range glued to new search-result bounds until the user explicitly sets it (marking it `modified`). */
function trackBounds(bounds: () => [number, number], minKey: 'seedsMin' | 'sizeMin', maxKey: 'seedsMax' | 'sizeMax', modifiedKey: 'isSeedsModified' | 'isSizeModified') {
  watch(bounds, ([newMin, newMax]) => {
    if (filters.value[modifiedKey]) return
    filters.value[minKey] = newMin
    filters.value[maxKey] = newMax
  })
}

trackBounds(() => seedsBounds.value, 'seedsMin', 'seedsMax', 'isSeedsModified')
trackBounds(() => sizeBounds.value, 'sizeMin', 'sizeMax', 'isSizeModified')

function resetToAutomatic(minKey: 'seedsMin' | 'sizeMin', maxKey: 'seedsMax' | 'sizeMax', modifiedKey: 'isSeedsModified' | 'isSizeModified', bounds: [number, number]) {
  filters.value[modifiedKey] = false
  filters.value[minKey] = bounds[0]
  filters.value[maxKey] = bounds[1]
}

function unclampedSliderValue(modelValue: number, bounds: [number, number], realMin: number, realMax: number): number {
  if (modelValue === bounds[1] && realMax > bounds[1]) return realMax
  if (modelValue === bounds[0] && realMin < bounds[0]) return realMin
  return modelValue
}

/** The slider works on a local range to stay smooth; the filters (and thus the filtered results) only follow once the user pauses. */
function useRangeSlider(minKey: 'seedsMin' | 'sizeMin', maxKey: 'seedsMax' | 'sizeMax', modifiedKey: 'isSeedsModified' | 'isSizeModified') {
  const range = ref<[number, number]>([filters.value[minKey], filters.value[maxKey]])

  const commit = useDebounceFn(() => {
    filters.value[minKey] = range.value[0]
    filters.value[maxKey] = range.value[1]
  }, 350)

  // Follow filters changed elsewhere (new results, reset, preset, precision dialog).
  watch([() => filters.value[minKey], () => filters.value[maxKey]], ([min, max]) => {
    range.value = [min, max]
  })

  return computed<[number, number]>({
    get: () => range.value,
    set: value => {
      filters.value[modifiedKey] = true
      range.value = value
      void commit()
    },
  })
}

const seedsSlider = useRangeSlider('seedsMin', 'seedsMax', 'isSeedsModified')
const sizeSlider = useRangeSlider('sizeMin', 'sizeMax', 'isSizeModified')

function rangeSideField(key: 'seedsMin' | 'seedsMax' | 'sizeMin' | 'sizeMax', modifiedKey: 'isSeedsModified' | 'isSizeModified') {
  return computed<number, string>({
    get: () => filters.value[key],
    set: raw => {
      const parsed = Number(raw)
      filters.value[modifiedKey] = true
      filters.value[key] = Number.isNaN(parsed) ? 0 : Math.max(parsed, 0)
    },
  })
}

const seedsMinModel = rangeSideField('seedsMin', 'isSeedsModified')
const seedsMaxModel = rangeSideField('seedsMax', 'isSeedsModified')
const sizeMinModel = rangeSideField('sizeMin', 'isSizeModified')
const sizeMaxModel = rangeSideField('sizeMax', 'isSizeModified')
</script>

<template>
  <div class="d-flex flex-wrap align-center ga-4 py-2">
    <v-text-field v-model="filters.title" density="compact" hide-details :label="t('searchEngine.filters.title.label')" style="min-width: 200px; flex-grow: 10" />

    <div class="search-filter-group d-flex flex-wrap align-center ga-2 flex-grow-1">
      <span class="text-body-2 flex-shrink-0">{{ t('searchEngine.filters.seeds.label') }}</span>
      <v-btn
        v-if="filters.isSeedsModified"
        density="compact"
        icon="mdi-refresh"
        :title="t('searchEngine.filters.rangeFilters.resetToAutomatic')"
        variant="text"
        @click="resetToAutomatic('seedsMin', 'seedsMax', 'isSeedsModified', seedsBounds)" />
      <v-btn density="compact" icon :title="t('searchEngine.filters.rangeFilters.precision')" variant="text">
        <v-icon icon="mdi-dots-vertical" />
        <SearchRangeFilterDialog v-model:max="seedsMaxModel" v-model:min="seedsMinModel" activator="parent" :title="t('searchEngine.filters.seeds.label')" />
      </v-btn>
      <v-range-slider
        v-model="seedsSlider"
        v-model:focused="seedsFocused"
        class="flex-grow-1"
        color="primary"
        :disabled="seedsBounds[0] === seedsBounds[1]"
        density="compact"
        hide-details
        :max="displayedSeedsBounds[1]"
        :min="displayedSeedsBounds[0]"
        :step="1"
        style="min-width: 8em"
        thumb-label="always"
        @end="syncSeedsBounds">
        <template #thumb-label="{ modelValue }">
          <div style="white-space: nowrap">{{ unclampedSliderValue(modelValue, displayedSeedsBounds, seedsSlider[0], seedsSlider[1]) }}</div>
        </template>
      </v-range-slider>
    </div>

    <div class="search-filter-group d-flex flex-wrap align-center ga-2 flex-grow-1">
      <span class="text-body-2 flex-shrink-0">{{ t('searchEngine.filters.size.label') }}</span>
      <v-btn
        v-if="filters.isSizeModified"
        density="compact"
        icon="mdi-refresh"
        :title="t('searchEngine.filters.rangeFilters.resetToAutomatic')"
        variant="text"
        @click="resetToAutomatic('sizeMin', 'sizeMax', 'isSizeModified', sizeBounds)" />
      <v-btn density="compact" icon :title="t('searchEngine.filters.rangeFilters.precision')" variant="text">
        <v-icon icon="mdi-dots-vertical" />
        <SearchRangeFilterDialog
          v-model:max="sizeMaxModel"
          v-model:min="sizeMinModel"
          activator="parent"
          :format="value => formatData({ data: value })"
          :title="t('searchEngine.filters.size.label')" />
      </v-btn>
      <v-range-slider
        v-model="sizeSlider"
        v-model:focused="sizeFocused"
        class="flex-grow-1"
        color="primary"
        :disabled="sizeBounds[0] === sizeBounds[1]"
        density="compact"
        hide-details
        :max="displayedSizeBounds[1]"
        :min="displayedSizeBounds[0]"
        :step="1"
        style="min-width: 8em"
        thumb-label="always"
        @end="syncSizeBounds">
        <template #thumb-label="{ modelValue }">
          <div style="white-space: nowrap">{{ formatData({ data: unclampedSliderValue(modelValue, displayedSizeBounds, sizeSlider[0], sizeSlider[1]) }) }}</div>
        </template>
      </v-range-slider>
    </div>
  </div>
</template>

<style scoped lang="scss">
.search-filter-group {
  width: 100%;

  @media (min-width: 600px) {
    width: auto;
    flex-shrink: 0;
  }
}
</style>
