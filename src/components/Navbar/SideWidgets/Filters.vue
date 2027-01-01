<script lang="ts" setup>
import { storeToRefs } from 'pinia'
import { computed, Ref } from 'vue'
import FilterSelectMulti from './FilterSelectMulti.vue'
import FilterSelectSingle from './FilterSelectSingle.vue'
import { useI18nUtils } from '@/composables'
import { FilterState, FilterType, TorrentState, TrackerSpecialFilter } from '@/constants/vuetorrent'
import { addPinnedSection, comparators, formatCategoryCount, resolveCategoryRule, sortPinnedFirst } from '@/helpers'
import { useAppStore, useCategoryStore, useTagStore, useTorrentStore, useTrackerStore, useSidebarStore, useVueTorrentStore } from '@/stores'
import type { CategoryNode } from '@/types/vuetorrent'

const { t, getTorrentStateString, getTrackerFilterLabel } = useI18nUtils()
const { categoryNodes, torrentsByCategory, subcategoriesEnabled } = storeToRefs(useCategoryStore())
const { tags: _tags, torrentsByTag } = storeToRefs(useTagStore())
const {
  torrents,
  torrentsByStatus,
  statusFilter,
  categoryFilterInclude,
  categoryFilterExclude,
  tagFilterInclude,
  tagFilterExclude,
  tagFilterType,
  torrentsByTracker,
  trackerFilterInclude,
  trackerFilterExclude,
  trackerFilterType,
} = storeToRefs(useTorrentStore())
const { hostnameTrackers } = storeToRefs(useTrackerStore())
const { filters } = storeToRefs(useSidebarStore())
const vueTorrentStore = useVueTorrentStore()
const appStore = useAppStore()

const statuses = computed(() =>
  Object.values(TorrentState)
    .filter(state => typeof state === 'number')
    .map(state => ({
      title: `${getTorrentStateString(state)} (${torrentsByStatus.value[state] ?? 0})`,
      value: state,
    }))
    .sort((a, b) => comparators.text.asc(a.title, b.title))
)

const categoryRules = computed(() => ({ include: new Set(categoryFilterInclude.value), exclude: new Set(categoryFilterExclude.value) }))

function getInheritedCategoryState(name: string) {
  const { rule, source } = resolveCategoryRule(name, categoryRules.value, subcategoriesEnabled.value)
  if (rule === 'none' || source === undefined || source === name) return undefined
  return { state: rule === 'include' ? FilterState.INCLUDED : FilterState.EXCLUDED, source } as const
}

function getCategoryItem(node: CategoryNode) {
  const hasChildren = node.children.length > 0

  return {
    title: `${node.name} (${formatCategoryCount(node)})`,
    value: node.name,
    coloredItem: { kind: 'category' as const, name: node.name },
    pin: { pinned: vueTorrentStore.isCategoryFavourite(node.name), toggle: () => vueTorrentStore.toggleCategoryFavourite(node.name) },
    inherited: getInheritedCategoryState(node.name),
    tooltip: hasChildren ? t('navbar.side.filters.category.countTooltip', { own: node.ownCount, total: node.totalCount }) : undefined,
  }
}

const categories = computed(() => [
  {
    title: `${t('navbar.side.filters.category.empty')} (${torrentsByCategory.value.get('') ?? 0})`,
    value: '',
    coloredItem: { kind: 'category' as const, name: '' },
  },
  ...addPinnedSection(categoryNodes.value.map(getCategoryItem), item => item.pin.pinned),
])

const tags = computed(() => [
  {
    title: `${t('navbar.side.filters.tag.empty')} (${torrentsByTag.value[''] ?? 0})`,
    value: null,
    coloredItem: { kind: 'tag' as const, name: '' },
  },
  ...sortPinnedFirst(
    _tags.value
      .map(tag => ({
        title: `${tag} (${torrentsByTag.value[tag] ?? 0})`,
        value: tag,
        coloredItem: { kind: 'tag' as const, name: tag },
        pin: { pinned: vueTorrentStore.isTagFavourite(tag), toggle: () => vueTorrentStore.toggleTagFavourite(tag) },
      }))
      .sort((a, b) => comparators.text.asc(a.value, b.value)),
    item => item.pin.pinned
  ),
])

const trackers = computed(() => [
  {
    title: `${t('navbar.side.filters.tracker.empty')} (${torrentsByTracker.value[TrackerSpecialFilter.UNTRACKED] ?? 0})`,
    value: TrackerSpecialFilter.UNTRACKED,
  },
  {
    title: `${t('navbar.side.filters.tracker.not_working')} (${torrentsByTracker.value[TrackerSpecialFilter.NOT_WORKING] ?? 0})`,
    value: TrackerSpecialFilter.NOT_WORKING,
  },
  ...[TrackerSpecialFilter.TRACKER_ERROR, TrackerSpecialFilter.ANNOUNCE_ERROR, TrackerSpecialFilter.TRACKER_WARNING]
    // Keep already-selected statuses (e.g. from a preset) removable on older servers
    .filter(filter => appStore.isFeatureAvailable('5.2.0') || trackerFilterInclude.value.includes(filter) || trackerFilterExclude.value.includes(filter))
    .map(filter => ({
      title: `${getTrackerFilterLabel(filter)} (${torrentsByTracker.value[filter] ?? 0})`,
      value: filter,
    })),
  ...hostnameTrackers.value
    .map(tracker => ({
      title: `${tracker} (${torrentsByTracker.value[tracker] ?? 0})`,
      value: tracker,
    }))
    .sort((a, b) => comparators.text.asc(a.title, b.title)),
])

function toggleFilterType(ref: Ref<FilterType>) {
  switch (ref.value) {
    case FilterType.CONJUNCTIVE:
      ref.value = FilterType.DISJUNCTIVE
      break
    case FilterType.DISJUNCTIVE:
      ref.value = FilterType.CONJUNCTIVE
      break
  }
}

function toggleTagFilterType() {
  toggleFilterType(tagFilterType)
}

function toggleTrackerFilterType() {
  toggleFilterType(trackerFilterType)
}

const activeStatuses = [
  TorrentState.UPLOADING,
  TorrentState.CHECKING_DISK,
  TorrentState.UL_FORCED,
  TorrentState.DOWNLOADING,
  TorrentState.META_DOWNLOAD,
  TorrentState.FORCED_META_DOWNLOAD,
  TorrentState.CHECKING_DISK,
  TorrentState.DL_FORCED,
  TorrentState.CHECKING_RESUME_DATA,
  TorrentState.MOVING,
]
const erroredStatuses = [TorrentState.ERROR, TorrentState.MISSING_FILES, TorrentState.UNKNOWN]
const offlineStatuses = [
  TorrentState.ERROR,
  TorrentState.MISSING_FILES,
  TorrentState.UNKNOWN,
  TorrentState.MOVING,
  TorrentState.DL_STOPPED,
  TorrentState.DL_STALLED,
  TorrentState.UL_STOPPED,
  TorrentState.CHECKING_DISK,
  TorrentState.CHECKING_RESUME_DATA,
]

function disableStatusFilter() {
  statusFilter.value = []
}

const activeTorrentsCount = computed(() => torrents.value.filter(t => activeStatuses.includes(t.state)).length)
function selectActive() {
  statusFilter.value = activeStatuses
}

const erroredTorrentsCount = computed(() => torrents.value.filter(t => erroredStatuses.includes(t.state)).length)
function selectError() {
  statusFilter.value = erroredStatuses
}

const offlineTorrentsCount = computed(() => torrents.value.filter(t => offlineStatuses.includes(t.state)).length)
function selectOffline() {
  statusFilter.value = offlineStatuses
}

function disableCategoryFilter() {
  categoryFilterInclude.value = []
  categoryFilterExclude.value = []
}

function disableTagFilter() {
  tagFilterInclude.value = []
  tagFilterExclude.value = []
}

function disableTrackerFilter() {
  trackerFilterInclude.value = []
  trackerFilterExclude.value = []
}
</script>

<template>
  <v-list v-if="filters.some(f => f.active)" class="pb-0 inherit-fg">
    <template v-for="filter in filters" :key="filter.name">
      <FilterSelectSingle
        v-if="filter.name === 'state' && filter.active"
        v-model="statusFilter"
        :title="t('navbar.side.filters.state.title')"
        :items="statuses"
        @disable="disableStatusFilter">
        <template #prepend-item>
          <v-list-item :title="`${t('navbar.side.filters.state.active')} (${activeTorrentsCount})`" @click="selectActive" />
          <v-list-item :title="`${t('navbar.side.filters.state.error')} (${erroredTorrentsCount})`" @click="selectError" />
          <v-list-item :title="`${t('navbar.side.filters.state.offline')} (${offlineTorrentsCount})`" @click="selectOffline" />
        </template>
      </FilterSelectSingle>

      <FilterSelectMulti
        v-if="filter.name === 'category' && filter.active"
        v-model:include="categoryFilterInclude"
        v-model:exclude="categoryFilterExclude"
        :title="t('navbar.side.filters.category.title')"
        :items="categories"
        @disable="disableCategoryFilter" />

      <FilterSelectMulti
        v-if="filter.name === 'tag' && filter.active"
        v-model:include="tagFilterInclude"
        v-model:exclude="tagFilterExclude"
        :title="t('navbar.side.filters.tag.title')"
        :items="tags"
        :filter-type="tagFilterType"
        @disable="disableTagFilter"
        @toggle-filter-type="toggleTagFilterType" />

      <FilterSelectMulti
        v-if="filter.name === 'tracker' && filter.active"
        v-model:include="trackerFilterInclude"
        v-model:exclude="trackerFilterExclude"
        :title="t('navbar.side.filters.tracker.title')"
        :items="trackers"
        :filter-type="trackerFilterType"
        @disable="disableTrackerFilter"
        @toggle-filter-type="toggleTrackerFilterType" />
    </template>
  </v-list>
</template>
