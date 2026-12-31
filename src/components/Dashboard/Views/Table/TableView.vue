<script lang="ts" setup>
import { useElementSize } from '@vueuse/core'
import { storeToRefs } from 'pinia'
import { computed, useTemplateRef } from 'vue'
import Header from './Header.vue'
import TableTorrent from './TableTorrent.vue'
import TableComponent from '@/components/Core/TableComponent.vue'
import { useI18nUtils } from '@/composables'
import { TorrentState } from '@/constants/vuetorrent'
import { comparators, getTorrentStateColor } from '@/helpers'
import { useAppStore, useDashboardStore, useTorrentStore, useVueTorrentStore } from '@/stores'
import { Torrent, Torrent as TorrentType } from '@/types/vuetorrent'

defineProps<{
  height: number
  paginatedTorrents: TorrentType[]
}>()

defineEmits<{
  onCheckboxClick: [e: { shiftKey: boolean; metaKey: boolean; ctrlKey: boolean }, torrent: TorrentType]
  onTorrentClick: [e: { shiftKey: boolean; metaKey: boolean; ctrlKey: boolean }, torrent: TorrentType]
  onTorrentDblClick: [torrent: TorrentType]
  onTorrentRightClick: [e: MouseEvent, torrent: TorrentType]
  startPress: [e: TouchEvent, torrent: TorrentType]
  endPress: []
}>()

const { t, getTorrentErrorString, getTorrentStateString } = useI18nUtils()
const appStore = useAppStore()
const dashboardStore = useDashboardStore()
const { sortCriterias } = storeToRefs(useTorrentStore())
const vuetorrentStore = useVueTorrentStore()

const table = useTemplateRef('table')
const nameHeader = useTemplateRef<{ $el: HTMLTableCellElement }[]>('nameHeader')
const { width: tableWidth } = useElementSize(table)
const { width: nameWidth } = useElementSize(() => nameHeader.value?.[0]?.$el, undefined, { box: 'border-box' })

// Leave at least half the viewport for the scrolling columns, even after resizing the title.
const pinName = computed(() => vuetorrentStore.pinTorrentName && nameWidth.value > 0 && nameWidth.value <= tableWidth.value / 2)

const torrentProperties = computed(() => vuetorrentStore.tableProperties.filter(ppt => ppt.active).sort((a, b) => comparators.numeric.asc(a.order, b.order)))
const sortCriteria = computed({
  get: () => sortCriterias.value[0],
  set: v => (sortCriterias.value = [{ value: v.value, reverse: v.reverse }]),
})

const headers = computed(() => [
  { key: 'statusIndicator', sortable: false },
  ...(dashboardStore.isSelectionMultiple ? [{ key: 'multipleSelectionCheckbox', sortable: false }] : []),
  { title: t('torrent.properties.name'), key: 'name' },
  ...torrentProperties.value.filter(ppt => appStore.isFeatureAvailable(ppt.qbitVersion)).map(ppt => ({ title: t(ppt.props.titleKey), key: ppt.sortKey })),
])

function onHeaderClick(sortKey: keyof Torrent) {
  const crit = sortCriteria.value
  if (crit.value === sortKey) {
    sortCriteria.value = { value: crit.value, reverse: !crit.reverse }
  } else {
    sortCriteria.value = { value: sortKey, reverse: crit.reverse }
  }
}

function isTorrentSelected(torrent: TorrentType) {
  return dashboardStore.isTorrentInSelection(torrent.hash)
}

function getTorrentRowColorClass(torrent: TorrentType) {
  return [isTorrentSelected(torrent) ? `bg-${getTorrentStateColor(torrent.state)}-darken-3` : '']
}
</script>

<template>
  <TableComponent
    id="torrentList"
    ref="table"
    density="compact"
    :mobile="false"
    :headers="headers"
    :items="paginatedTorrents"
    :height="height"
    :item-height="36"
    items-per-page="-1"
    hide-default-footer
    fixed-header>
    <template #headers="{ columns }">
      <tr>
        <template v-for="header in columns" :key="header.key">
          <th v-if="header.key === 'statusIndicator'" class="px-1" />
          <th v-else-if="header.key === 'multipleSelectionCheckbox'" :data-resizable-key="header.key" />
          <Header
            v-else
            :ref="header.key === 'name' ? 'nameHeader' : undefined"
            :class="{ 'v-data-table-column--fixed': pinName && header.key === 'name' }"
            :title="header.title!"
            :sort-key="header.key!"
            :data-resizable-key="header.key"
            @on-header-click="onHeaderClick(header.key as keyof Torrent)" />
        </template>
      </tr>
    </template>

    <template #item="{ item: torrent }">
      <tr
        v-ripple
        data-custom-context-menu
        :class="['cursor-pointer', 'selected', 'ripple-fix', getTorrentRowColorClass(torrent)]"
        style="user-select: none; -webkit-user-select: none"
        @contextmenu.prevent="$emit('onTorrentRightClick', $event, torrent)"
        @click="$emit('onTorrentClick', $event, torrent)"
        @dblclick="$emit('onTorrentDblClick', torrent)"
        @touchcancel.passive="$emit('endPress')"
        @touchend.passive="$emit('endPress')"
        @touchmove.passive="$emit('endPress')"
        @touchstart="$emit('startPress', $event, torrent)">
        <v-tooltip top>
          <template #activator="{ props }">
            <td v-bind="props" :class="`pa-0 bg-torrent-${TorrentState[torrent.state].toLowerCase()}`" />
          </template>
          <div>{{ getTorrentStateString(torrent.state) }}</div>
          <div v-if="getTorrentErrorString(torrent.error)" class="text-caption">{{ getTorrentErrorString(torrent.error) }}</div>
        </v-tooltip>

        <td v-if="dashboardStore.isSelectionMultiple">
          <v-checkbox-btn
            :model-value="isTorrentSelected(torrent)"
            :color="`torrent-${TorrentState[torrent.state].toLowerCase()}`"
            variant="text"
            @click.prevent.stop="$emit('onCheckboxClick', $event, torrent)" />
        </td>

        <td :class="{ 'v-data-table-column--fixed': pinName }">
          {{ torrent.name }}
        </td>
        <TableTorrent :torrent="torrent" />
      </tr>
    </template>
  </TableComponent>
</template>

<style lang="scss">
// applyColumnWidths sets position: relative inline on every resizable header.
#torrentList th.v-data-table-column--fixed {
  position: sticky !important;
}

@layer vuetify-components {
  #torrentList {
    background-color: unset;

    tbody tr:nth-child(odd):has(> .v-data-table-column--fixed) {
      background-color: rgb(var(--v-theme-background));
    }

    td.v-data-table-column--fixed {
      background-color: inherit;
    }

    tbody tr:nth-child(even) {
      background-color: rgb(var(--v-theme-surface));
    }

    tbody tr.selected {
      position: relative;

      &:nth-child(odd)::after {
        content: '';
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
      }
    }
  }
}
</style>
