<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import { useDisplay } from 'vuetify'
import ActiveFilterGroup from './ActiveFilterGroup.vue'
import { useI18nUtils } from '@/composables'
import { FilterState, TorrentState, TrackerSpecialFilter } from '@/constants/vuetorrent'
import { arrayRemove, getTorrentStateColor } from '@/helpers'
import { useTorrentStore } from '@/stores'

const { mobile, xs: isPhone } = useDisplay()
const { t, getTorrentStateString, getTrackerFilterLabel } = useI18nUtils()
const {
  isTextFilterActive,
  textFilter,
  isStatusFilterActive,
  statusFilter,
  isCategoryFilterActive,
  categoryFilterInclude,
  categoryFilterExclude,
  isTagFilterActive,
  tagFilterInclude,
  tagFilterExclude,
  isTrackerFilterActive,
  trackerFilterInclude,
  trackerFilterExclude,
} = storeToRefs(useTorrentStore())

const aggregatedCategoryFilters = computed(() => {
  const included = categoryFilterInclude.value.map(category => ({ value: category, state: FilterState.INCLUDED }))
  const excluded = categoryFilterExclude.value.map(category => ({ value: category, state: FilterState.EXCLUDED }))
  return [...included, ...excluded]
})
const aggregatedTagFilters = computed(() => {
  const included = Array.from(tagFilterInclude.value).map(tag => ({ value: tag, state: FilterState.INCLUDED }))
  const excluded = Array.from(tagFilterExclude.value).map(tag => ({ value: tag, state: FilterState.EXCLUDED }))
  return [...included, ...excluded]
})
const aggregatedTrackerFilters = computed(() => {
  const included = Array.from(trackerFilterInclude.value).map(tracker => ({ value: tracker, state: FilterState.INCLUDED }))
  const excluded = Array.from(trackerFilterExclude.value).map(tracker => ({ value: tracker, state: FilterState.EXCLUDED }))
  return [...included, ...excluded]
})

function filterIcon(state: FilterState) {
  return state === FilterState.EXCLUDED ? 'mdi-filter-minus' : 'mdi-filter-plus'
}

const statusItems = computed(() => statusFilter.value.map(value => ({ value, title: getTorrentStateString(value), icon: 'mdi-filter' })))
const categoryItems = computed(() =>
  aggregatedCategoryFilters.value.map(({ value, state }) => ({
    value,
    title: value === '' ? t('navbar.side.filters.category.empty') : value,
    icon: filterIcon(state),
  }))
)
const tagItems = computed(() =>
  aggregatedTagFilters.value.map(({ value, state }) => ({
    value,
    title: value === null ? t('navbar.side.filters.tag.empty') : value,
    icon: filterIcon(state),
  }))
)
const trackerItems = computed(() => aggregatedTrackerFilters.value.map(({ value, state }) => ({ value, title: getTrackerFilterLabel(value), icon: filterIcon(state) })))

const globalFilterActive = computed(
  () =>
    (isTextFilterActive.value && isTextFilterPresent.value) ||
    (isStatusFilterActive.value && isStatusFilterPresent.value) ||
    (isCategoryFilterActive.value && isCategoryFilterPresent.value) ||
    (isTagFilterActive.value && isTagFilterPresent.value) ||
    (isTrackerFilterActive.value && isTrackerFilterPresent.value)
)

const isTextFilterPresent = computed(() => textFilter.value.length > 0)
const isStatusFilterPresent = computed(() => statusFilter.value.length > 0)
const isCategoryFilterPresent = computed(() => aggregatedCategoryFilters.value.length > 0)
const isTagFilterPresent = computed(() => aggregatedTagFilters.value.length > 0)
const isTrackerFilterPresent = computed(() => aggregatedTrackerFilters.value.length > 0)

const globalFilterColor = computed(() => (globalFilterActive.value ? 'active-global' : 'active-global-disabled'))
const textFilterColor = computed(() => (isTextFilterActive.value ? 'active-text' : 'active-text-disabled'))
const singleStatusFilterColor = computed(() =>
  isStatusFilterActive.value ? getTorrentStateColor(statusFilter.value[0]) : `${getTorrentStateColor(statusFilter.value[0])}-darken-2`
)
const statusFilterColor = computed(() => (isStatusFilterActive.value ? 'active-status' : 'active-status-disabled'))
const categoryFilterColor = computed(() => (isCategoryFilterActive.value ? 'active-category' : 'active-category-disabled'))
const tagFilterColor = computed(() => (isTagFilterActive.value ? 'active-tag' : 'active-tag-disabled'))
const trackerFilterColor = computed(() => (isTrackerFilterActive.value ? 'active-tracker' : 'active-tracker-disabled'))

const filterPresentCount = computed(
  () =>
    Number(isTextFilterPresent.value) +
    Number(isStatusFilterPresent.value) +
    Number(isCategoryFilterPresent.value) +
    Number(isTagFilterPresent.value) +
    Number(isTrackerFilterPresent.value)
)

const filterActiveCount = computed(
  () =>
    Number(isTextFilterPresent.value && isTextFilterActive.value) +
    Number(isStatusFilterPresent.value && isStatusFilterActive.value) +
    Number(isCategoryFilterPresent.value && isCategoryFilterActive.value) +
    Number(isTagFilterPresent.value && isTagFilterActive.value) +
    Number(isTrackerFilterPresent.value && isTrackerFilterActive.value)
)

function toggleAllFilters() {
  if (globalFilterActive.value) {
    if (isTextFilterPresent.value) isTextFilterActive.value = false
    if (isStatusFilterPresent.value) isStatusFilterActive.value = false
    if (isCategoryFilterPresent.value) isCategoryFilterActive.value = false
    if (isTagFilterPresent.value) isTagFilterActive.value = false
    if (isTrackerFilterPresent.value) isTrackerFilterActive.value = false
  } else {
    if (isTextFilterPresent.value) isTextFilterActive.value = true
    if (isStatusFilterPresent.value) isStatusFilterActive.value = true
    if (isCategoryFilterPresent.value) isCategoryFilterActive.value = true
    if (isTagFilterPresent.value) isTagFilterActive.value = true
    if (isTrackerFilterPresent.value) isTrackerFilterActive.value = true
  }
}

function resetAllFilters() {
  resetTextFilter()
  resetStatusFilter()
  resetCategoryFilter()
  resetTagFilter()
  resetTrackerFilter()
}

function toggleTextFilter() {
  isTextFilterActive.value = !isTextFilterActive.value
}

function resetTextFilter() {
  textFilter.value = ''
}

function toggleStatusFilter() {
  isStatusFilterActive.value = !isStatusFilterActive.value
}

function resetStatusFilter() {
  statusFilter.value = []
}

function removeStatusFilter(value: TorrentState) {
  arrayRemove(statusFilter.value, value)
}

function toggleCategoryFilter() {
  isCategoryFilterActive.value = !isCategoryFilterActive.value
}

function resetCategoryFilter() {
  categoryFilterInclude.value = []
  categoryFilterExclude.value = []
}

function removeCategoryFilter(value: string) {
  arrayRemove(categoryFilterInclude.value, value)
  arrayRemove(categoryFilterExclude.value, value)
}

function toggleTagFilter() {
  isTagFilterActive.value = !isTagFilterActive.value
}

function resetTagFilter() {
  tagFilterInclude.value = []
  tagFilterExclude.value = []
}

function removeTagFilter(value: string | null) {
  arrayRemove(tagFilterInclude.value, value)
  arrayRemove(tagFilterExclude.value, value)
}

function toggleTrackerFilter() {
  isTrackerFilterActive.value = !isTrackerFilterActive.value
}

function resetTrackerFilter() {
  trackerFilterInclude.value = []
  trackerFilterExclude.value = []
}

function removeTrackerFilter(value: string | TrackerSpecialFilter) {
  arrayRemove(trackerFilterInclude.value, value)
  arrayRemove(trackerFilterExclude.value, value)
}
</script>

<template>
  <v-menu close-delay="5" open-delay="0" :close-on-content-click="false" :open-on-click="mobile" :open-on-hover="!mobile" :open-on-focus="!mobile">
    <template #activator="{ props }">
      <v-slide-x-transition>
        <v-chip
          v-if="filterPresentCount > 0"
          v-bind="props"
          :class="isPhone ? 'flex-shrink-0 mx-1' : 'ml-6'"
          :color="globalFilterColor"
          variant="elevated"
          :closable="!isPhone"
          :aria-label="t('navbar.top.active_filters.menu_label', filterActiveCount)"
          @click="mobile ? undefined : toggleAllFilters()"
          @click:close="resetAllFilters()">
          <template #prepend>
            <v-icon class="mr-1" @click.stop="mobile ? toggleAllFilters() : undefined">
              {{ globalFilterActive ? 'mdi-filter' : 'mdi-filter-off' }}
            </v-icon>
          </template>
          {{ isPhone ? filterActiveCount : t('navbar.top.active_filters.menu_label', filterActiveCount) }}
        </v-chip>
      </v-slide-x-transition>
    </template>

    <div class="d-flex flex-column flex-gap-row mt-3">
      <v-chip v-if="isTextFilterPresent" :color="textFilterColor" variant="elevated" closable @click="toggleTextFilter()" @click:close="resetTextFilter()">
        <template #prepend>
          <v-icon class="mr-1">
            {{ isTextFilterActive ? 'mdi-filter' : 'mdi-filter-off' }}
          </v-icon>
        </template>
        {{ t('navbar.top.active_filters.text', { value: textFilter }) }}
      </v-chip>

      <template v-if="isStatusFilterPresent">
        <v-chip v-if="statusFilter.length === 1" :color="singleStatusFilterColor" variant="elevated" closable @click="toggleStatusFilter()" @click:close="resetStatusFilter()">
          <template #prepend>
            <v-icon class="mr-1">
              {{ isStatusFilterActive ? 'mdi-filter' : 'mdi-filter-off' }}
            </v-icon>
          </template>
          {{ t('navbar.top.active_filters.state', { value: getTorrentStateString(statusFilter[0]) }) }}
        </v-chip>
        <ActiveFilterGroup
          v-else
          :label="t('navbar.top.active_filters.multiple_state', statusFilter.length)"
          :color="statusFilterColor"
          :active="isStatusFilterActive"
          :items="statusItems"
          @toggle="toggleStatusFilter"
          @reset="resetStatusFilter"
          @remove="removeStatusFilter" />
      </template>

      <template v-if="isCategoryFilterPresent">
        <v-chip
          v-if="aggregatedCategoryFilters.length === 1"
          :color="categoryFilterColor"
          variant="elevated"
          closable
          @click="toggleCategoryFilter()"
          @click:close="resetCategoryFilter()">
          <template #prepend>
            <v-icon class="mr-1">
              {{ isCategoryFilterActive ? (aggregatedCategoryFilters[0].state === FilterState.EXCLUDED ? 'mdi-filter-minus' : 'mdi-filter-plus') : 'mdi-filter-off' }}
            </v-icon>
          </template>
          {{
            t('navbar.top.active_filters.category', {
              value: aggregatedCategoryFilters[0].value === '' ? t('navbar.side.filters.category.empty') : aggregatedCategoryFilters[0].value,
            })
          }}
        </v-chip>
        <ActiveFilterGroup
          v-else
          :label="t('navbar.top.active_filters.multiple_category', aggregatedCategoryFilters.length)"
          :color="categoryFilterColor"
          :active="isCategoryFilterActive"
          :items="categoryItems"
          @toggle="toggleCategoryFilter"
          @reset="resetCategoryFilter"
          @remove="removeCategoryFilter" />
      </template>

      <template v-if="isTagFilterPresent">
        <v-chip v-if="aggregatedTagFilters.length === 1" :color="tagFilterColor" variant="elevated" closable @click="toggleTagFilter()" @click:close="resetTagFilter()">
          <template #prepend>
            <v-icon class="mr-1">
              {{ isTagFilterActive ? (aggregatedTagFilters[0].state === FilterState.EXCLUDED ? 'mdi-filter-minus' : 'mdi-filter-plus') : 'mdi-filter-off' }}
            </v-icon>
          </template>
          {{ t('navbar.top.active_filters.tag', { value: aggregatedTagFilters[0].value === null ? t('navbar.side.filters.tag.empty') : aggregatedTagFilters[0].value }) }}
        </v-chip>
        <ActiveFilterGroup
          v-else
          :label="t('navbar.top.active_filters.multiple_tag', aggregatedTagFilters.length)"
          :color="tagFilterColor"
          :active="isTagFilterActive"
          :items="tagItems"
          @toggle="toggleTagFilter"
          @reset="resetTagFilter"
          @remove="removeTagFilter" />
      </template>

      <template v-if="isTrackerFilterPresent">
        <v-chip
          v-if="aggregatedTrackerFilters.length === 1"
          :color="trackerFilterColor"
          variant="elevated"
          closable
          @click="toggleTrackerFilter()"
          @click:close="resetTrackerFilter()">
          <template #prepend>
            <v-icon class="mr-1">
              {{ isTrackerFilterActive ? (aggregatedTrackerFilters[0].state === FilterState.EXCLUDED ? 'mdi-filter-minus' : 'mdi-filter-plus') : 'mdi-filter-off' }}
            </v-icon>
          </template>
          <span>{{ t('navbar.top.active_filters.tracker', { value: getTrackerFilterLabel(aggregatedTrackerFilters[0].value) }) }}</span>
        </v-chip>
        <ActiveFilterGroup
          v-else
          :label="t('navbar.top.active_filters.multiple_tracker', aggregatedTrackerFilters.length)"
          :color="trackerFilterColor"
          :active="isTrackerFilterActive"
          :items="trackerItems"
          @toggle="toggleTrackerFilter"
          @reset="resetTrackerFilter"
          @remove="removeTrackerFilter" />
      </template>
    </div>
  </v-menu>
</template>
