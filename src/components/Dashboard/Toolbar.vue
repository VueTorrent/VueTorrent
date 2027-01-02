<script setup lang="ts">
import { useSorted, useTimeoutFn } from '@vueuse/core'
import { storeToRefs } from 'pinia'
import { computed, defineAsyncComponent, mergeProps, onMounted, shallowRef } from 'vue'
import { useDisplay } from 'vuetify'
import QuickFilters from './QuickFilters.vue'
import TorrentSearchbar from '@/components/TorrentSearchbar.vue'
import { useI18nUtils } from '@/composables'
import { DashboardDisplayMode } from '@/constants/vuetorrent'
import { comparators } from '@/helpers'
import { useDashboardStore, useDialogStore, useNavbarStore, useTorrentStore, useVueTorrentStore } from '@/stores'
import { Torrent } from '@/types/vuetorrent'

const { t } = useI18nUtils()

const dashboardStore = useDashboardStore()
const { torrentCountString, isSelectionMultiple, displayMode } = storeToRefs(dashboardStore)
const dialogStore = useDialogStore()
const { isDrawerOpen } = storeToRefs(useNavbarStore())
const torrentStore = useTorrentStore()
const { sortCriterias } = storeToRefs(torrentStore)
const vuetorrentStore = useVueTorrentStore()
const { xs: isPhone } = useDisplay()

type SortOption = { title: string; value: keyof Torrent; isPinned: boolean }

const torrentSortOptions = useSorted<SortOption>(
  () => [
    { value: 'added_on', title: t('torrent.properties.added_on'), isPinned: vuetorrentStore.isTorrentSortFavourite('added_on') },
    { value: 'amount_left', title: t('torrent.properties.amount_left'), isPinned: vuetorrentStore.isTorrentSortFavourite('amount_left') },
    { value: 'availability', title: t('torrent.properties.availability'), isPinned: vuetorrentStore.isTorrentSortFavourite('availability') },
    { value: 'available_peers', title: t('torrent.properties.available_peers'), isPinned: vuetorrentStore.isTorrentSortFavourite('available_peers') },
    { value: 'available_seeds', title: t('torrent.properties.available_seeds'), isPinned: vuetorrentStore.isTorrentSortFavourite('available_seeds') },
    { value: 'avgDownloadSpeed', title: t('torrent.properties.avg_download_speed'), isPinned: vuetorrentStore.isTorrentSortFavourite('avgDownloadSpeed') },
    { value: 'avgUploadSpeed', title: t('torrent.properties.avg_upload_speed'), isPinned: vuetorrentStore.isTorrentSortFavourite('avgUploadSpeed') },
    { value: 'basename_content_path', title: t('torrent.properties.basename_content_path'), isPinned: vuetorrentStore.isTorrentSortFavourite('basename_content_path') },
    { value: 'basename_download_path', title: t('torrent.properties.basename_download_path'), isPinned: vuetorrentStore.isTorrentSortFavourite('basename_download_path') },
    { value: 'basename_save_path', title: t('torrent.properties.basename_save_path'), isPinned: vuetorrentStore.isTorrentSortFavourite('basename_save_path') },
    { value: 'category', title: t('torrent.properties.category'), isPinned: vuetorrentStore.isTorrentSortFavourite('category') },
    { value: 'comment', title: t('torrent.properties.comment'), isPinned: vuetorrentStore.isTorrentSortFavourite('comment') },
    { value: 'completed_on', title: t('torrent.properties.completed_on'), isPinned: vuetorrentStore.isTorrentSortFavourite('completed_on') },
    { value: 'content_path', title: t('torrent.properties.content_path'), isPinned: vuetorrentStore.isTorrentSortFavourite('content_path') },
    { value: 'dl_limit', title: t('torrent.properties.download_limit'), isPinned: vuetorrentStore.isTorrentSortFavourite('dl_limit') },
    { value: 'dlspeed', title: t('torrent.properties.download_speed'), isPinned: vuetorrentStore.isTorrentSortFavourite('dlspeed') },
    { value: 'download_path', title: t('torrent.properties.download_path'), isPinned: vuetorrentStore.isTorrentSortFavourite('download_path') },
    { value: 'downloaded', title: t('torrent.properties.downloaded'), isPinned: vuetorrentStore.isTorrentSortFavourite('downloaded') },
    { value: 'downloaded_session', title: t('torrent.properties.downloaded_session'), isPinned: vuetorrentStore.isTorrentSortFavourite('downloaded_session') },
    { value: 'eta', title: t('torrent.properties.eta'), isPinned: vuetorrentStore.isTorrentSortFavourite('eta') },
    { value: 'globalSpeed', title: t('torrent.properties.global_speed'), isPinned: vuetorrentStore.isTorrentSortFavourite('globalSpeed') },
    { value: 'globalVolume', title: t('torrent.properties.global_volume'), isPinned: vuetorrentStore.isTorrentSortFavourite('globalVolume') },
    { value: 'hash', title: t('torrent.properties.hash'), isPinned: vuetorrentStore.isTorrentSortFavourite('hash') },
    { value: 'hasMetadata', title: t('torrent.properties.has_metadata'), isPinned: vuetorrentStore.isTorrentSortFavourite('hasMetadata') },
    { value: 'infohash_v1', title: t('torrent.properties.infohash_v1'), isPinned: vuetorrentStore.isTorrentSortFavourite('infohash_v1') },
    { value: 'infohash_v2', title: t('torrent.properties.infohash_v2'), isPinned: vuetorrentStore.isTorrentSortFavourite('infohash_v2') },
    { value: 'last_activity', title: t('torrent.properties.last_activity'), isPinned: vuetorrentStore.isTorrentSortFavourite('last_activity') },
    {
      value: 'max_inactive_seeding_time',
      title: t('torrent.properties.inactive_seeding_time_limit'),
      isPinned: vuetorrentStore.isTorrentSortFavourite('max_inactive_seeding_time'),
    },
    { value: 'max_ratio', title: t('torrent.properties.ratio_limit'), isPinned: vuetorrentStore.isTorrentSortFavourite('max_ratio') },
    { value: 'max_seeding_time', title: t('torrent.properties.seeding_time_limit'), isPinned: vuetorrentStore.isTorrentSortFavourite('max_seeding_time') },
    { value: 'name', title: t('torrent.properties.name'), isPinned: vuetorrentStore.isTorrentSortFavourite('name') },
    { value: 'num_leechs', title: t('torrent.properties.num_leechs'), isPinned: vuetorrentStore.isTorrentSortFavourite('num_leechs') },
    { value: 'num_seeds', title: t('torrent.properties.num_seeds'), isPinned: vuetorrentStore.isTorrentSortFavourite('num_seeds') },
    { value: 'popularity', title: t('torrent.properties.popularity'), isPinned: vuetorrentStore.isTorrentSortFavourite('popularity') },
    { value: 'priority', title: t('torrent.properties.priority'), isPinned: vuetorrentStore.isTorrentSortFavourite('priority') },
    { value: 'private', title: t('torrent.properties.private'), isPinned: vuetorrentStore.isTorrentSortFavourite('private') },
    { value: 'progress', title: t('torrent.properties.progress'), isPinned: vuetorrentStore.isTorrentSortFavourite('progress') },
    { value: 'ratio', title: t('torrent.properties.ratio'), isPinned: vuetorrentStore.isTorrentSortFavourite('ratio') },
    { value: 'reannounce', title: t('torrent.properties.reannounce'), isPinned: vuetorrentStore.isTorrentSortFavourite('reannounce') },
    { value: 'rootPath', title: t('torrent.properties.root_path'), isPinned: vuetorrentStore.isTorrentSortFavourite('rootPath') },
    { value: 'savePath', title: t('torrent.properties.save_path'), isPinned: vuetorrentStore.isTorrentSortFavourite('savePath') },
    { value: 'seeding_time', title: t('torrent.properties.seeding_time'), isPinned: vuetorrentStore.isTorrentSortFavourite('seeding_time') },
    { value: 'seen_complete', title: t('torrent.properties.seen_complete'), isPinned: vuetorrentStore.isTorrentSortFavourite('seen_complete') },
    { value: 'size', title: t('torrent.properties.size'), isPinned: vuetorrentStore.isTorrentSortFavourite('size') },
    { value: 'state', title: t('torrent.properties.state'), isPinned: vuetorrentStore.isTorrentSortFavourite('state') },
    { value: 'tags', title: t('torrent.properties.tags'), isPinned: vuetorrentStore.isTorrentSortFavourite('tags') },
    { value: 'time_active', title: t('torrent.properties.time_active'), isPinned: vuetorrentStore.isTorrentSortFavourite('time_active') },
    { value: 'total_size', title: t('torrent.properties.total_size'), isPinned: vuetorrentStore.isTorrentSortFavourite('total_size') },
    { value: 'trackerDomain', title: t('torrent.properties.tracker'), isPinned: vuetorrentStore.isTorrentSortFavourite('trackerDomain') },
    { value: 'trackers_count', title: t('torrent.properties.trackers_count'), isPinned: vuetorrentStore.isTorrentSortFavourite('trackers_count') },
    { value: 'up_limit', title: t('torrent.properties.upload_limit'), isPinned: vuetorrentStore.isTorrentSortFavourite('up_limit') },
    { value: 'uploaded', title: t('torrent.properties.uploaded'), isPinned: vuetorrentStore.isTorrentSortFavourite('uploaded') },
    { value: 'uploaded_session', title: t('torrent.properties.uploaded_session'), isPinned: vuetorrentStore.isTorrentSortFavourite('uploaded_session') },
    { value: 'upspeed', title: t('torrent.properties.upload_speed'), isPinned: vuetorrentStore.isTorrentSortFavourite('upspeed') },
  ],
  (a, b) => comparators.boolean.desc(a.isPinned, b.isPinned) || comparators.text.asc(a.title, b.title)
)

const sortOption = computed({
  get: () => sortCriterias.value[0],
  set: v => {
    sortCriterias.value = [{ value: v.value, reverse: v.reverse }]
  },
})

// Two things make the sort menu glitch when it opens, and they need separate fixes:
// - Vuetify mounts a menu when it is opened and starts animating it in the same frame, before it has been measured and positioned, which makes
//   it sweep sideways. Mounting it ahead of time avoids that, but it holds about fifty options, so wait until the toolbar has rendered
//   rather than slowing down the first paint.
// - Its default transition scales the menu up from the select. On a tall list that squashes the options to a third of their height and
//   slides them into place, so use a reveal instead (see the `sort-menu` classes below), which animates how much of the menu is shown
//   without ever scaling the options themselves.
const sortMenuTransition = computed(() => (vuetorrentStore.keepDefaultTransitions ? 'sort-menu' : 'fade-transition'))
const isSortMenuPrepared = shallowRef(false)
const { start: prepareSortMenu } = useTimeoutFn(() => (isSortMenuPrepared.value = true), 300, { immediate: false })
onMounted(prepareSortMenu)

function inverseSort() {
  sortOption.value = { value: sortOption.value.value, reverse: !sortOption.value.reverse }
}

function setSortOption(value: keyof Torrent) {
  sortOption.value = { value, reverse: sortOption.value.reverse }
}

function openFilterPresetsDialog() {
  dialogStore.createDialog(defineAsyncComponent(() => import('@/components/Dialogs/FilterPresetsDialog.vue')))
}

function toggleSelectMode() {
  if (isSelectionMultiple.value) {
    dashboardStore.unselectAllTorrents()
  }
  isSelectionMultiple.value = !isSelectionMultiple.value
}
</script>

<template>
  <TorrentSearchbar v-if="$vuetify.display.sm || $vuetify.display.md" class="my-2" />
  <div class="d-flex flex-wrap mb-2 align-center toolbar-row">
    <v-tooltip :text="t('dashboard.toggleSelectMode')" location="top">
      <template #activator="{ props }">
        <v-btn :icon="isSelectionMultiple ? 'mdi-checkbox-marked' : 'mdi-checkbox-blank-outline'" v-bind="props" variant="plain" @click="toggleSelectMode" />
      </template>
    </v-tooltip>
    <v-menu>
      <template #activator="{ props: menu }">
        <v-tooltip :text="t('dashboard.displayMode.title')" location="top">
          <template #activator="{ props: tooltip }">
            <v-btn icon v-bind="mergeProps(menu, tooltip)" variant="plain">
              <v-icon v-if="displayMode === DashboardDisplayMode.LIST" icon="mdi-view-list" />
              <v-icon v-if="displayMode === DashboardDisplayMode.GRID" icon="mdi-view-grid" />
              <v-icon v-if="displayMode === DashboardDisplayMode.TABLE" icon="mdi-table" />
            </v-btn>
          </template>
        </v-tooltip>
      </template>
      <v-list>
        <v-list-item :title="t('dashboard.displayMode.list')" prepend-icon="mdi-view-list" @click="displayMode = DashboardDisplayMode.LIST" />
        <v-list-item :title="t('dashboard.displayMode.grid')" prepend-icon="mdi-view-grid" @click="displayMode = DashboardDisplayMode.GRID" />
        <v-list-item :title="t('dashboard.displayMode.table')" prepend-icon="mdi-table" @click="displayMode = DashboardDisplayMode.TABLE" />
      </v-list>
    </v-menu>
    <v-tooltip :text="t('dashboard.toggleSortOrder')" location="top">
      <template #activator="{ props }">
        <v-btn :icon="sortOption.reverse ? 'mdi-sort-descending' : 'mdi-sort-ascending'" v-bind="props" variant="plain" @click="inverseSort()" />
      </template>
    </v-tooltip>
    <div class="d-flex align-center pl-2" :class="{ 'sort-select-fluid': isPhone }">
      <v-select
        :model-value="sortOption.value"
        :items="torrentSortOptions"
        :label="t('dashboard.sortLabel')"
        density="compact"
        hide-details
        variant="solo-filled"
        :menu-props="{ eager: isSortMenuPrepared, transition: sortMenuTransition }"
        :style="isPhone ? undefined : `width: ${$vuetify.display.sm && isDrawerOpen ? 140 : 260}px`"
        @update:model-value="setSortOption">
        <template #item="{ item, props: itemProps }">
          <v-list-item v-bind="itemProps" :title="item.title">
            <template #append>
              <v-btn
                :icon="item.isPinned ? 'mdi-star' : 'mdi-star-outline'"
                :aria-label="item.isPinned ? t('dashboard.unpinSortFavourite') : t('dashboard.pinSortFavourite')"
                :aria-pressed="item.isPinned"
                density="comfortable"
                size="small"
                variant="text"
                @click.stop="vuetorrentStore.toggleTorrentSortFavourite(item.value)" />
            </template>
          </v-list-item>
        </template>
      </v-select>
    </div>
    <v-tooltip :text="t('navbar.top.quick_filters.manage')" location="top">
      <template #activator="{ props }">
        <v-btn icon="mdi-filter-cog" v-bind="props" variant="plain" :aria-label="t('navbar.top.quick_filters.manage')" @click="openFilterPresetsDialog" />
      </template>
    </v-tooltip>
    <QuickFilters v-if="$vuetify.display.lgAndUp" class="mx-3" />

    <v-spacer v-if="!isPhone" />

    <div v-if="!isPhone" class="d-flex justify-end align-center text-uppercase text-body-medium text-select text-no-wrap ml-auto mr-2">
      {{ torrentCountString }}
    </div>
  </div>
  <div v-if="isPhone" class="torrent-count text-uppercase text-body-medium text-medium-emphasis text-select">
    {{ torrentCountString }}
  </div>
  <QuickFilters v-if="!$vuetify.display.lgAndUp" class="mb-2" />
</template>

<style scoped>
/* When the controls and the torrent count don't fit side by side the count wraps to its own line, instead of overflowing the page */
.toolbar-row {
  row-gap: 4px;
}

/* On phones the sort select takes the room left by the buttons, instead of a fixed width that truncates its label */
.sort-select-fluid {
  flex: 1 1 0;
  min-width: 0;
}

.torrent-count {
  margin: -4px 8px 8px;
}
</style>

<style>
/*
 * Opening animation of the sort menu: it is revealed from the top, as if growing out of the select, with a short fade and a few pixels of
 * travel. This is not a scale: Vuetify's default scales a menu from the size of the select, which squashes a list this tall.
 * The end state reaches past the menu so that its shadow isn't clipped while it animates. Timings and curves are Vuetify's own.
 */
.sort-menu-enter-active,
.sort-menu-leave-active {
  transition:
    opacity 225ms cubic-bezier(0, 0, 0.2, 1),
    transform 225ms cubic-bezier(0, 0, 0.2, 1),
    -webkit-clip-path 225ms cubic-bezier(0, 0, 0.2, 1),
    clip-path 225ms cubic-bezier(0, 0, 0.2, 1);
}

.sort-menu-leave-active {
  transition-duration: 125ms;
  transition-timing-function: cubic-bezier(0.4, 0, 1, 1);
}

.sort-menu-enter-from,
.sort-menu-leave-to {
  opacity: 0;
  transform: translateY(-8px);
  -webkit-clip-path: inset(0 0 100% 0);
  clip-path: inset(0 0 100% 0);
}

.sort-menu-enter-to,
.sort-menu-leave-from {
  opacity: 1;
  transform: none;
  -webkit-clip-path: inset(-10% -10% -10% -10%);
  clip-path: inset(-10% -10% -10% -10%);
}

@media (prefers-reduced-motion: reduce) {
  .sort-menu-enter-active,
  .sort-menu-leave-active {
    transition-property: opacity;
  }

  .sort-menu-enter-from,
  .sort-menu-leave-to {
    transform: none;
    -webkit-clip-path: none;
    clip-path: none;
  }
}
</style>
