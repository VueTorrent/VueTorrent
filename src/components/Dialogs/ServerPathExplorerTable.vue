<script setup lang="ts">
import { useElementSize } from '@vueuse/core'
import { computed, ref, useTemplateRef } from 'vue'
import { useI18nUtils, useNumberFormatter } from '@/composables'
import { isDirEntry, isFileEntry, type FsEntry } from '@/composables/ServerDirectoryFetcher'
import { comparators, formatTimeSec, getFileIcon } from '@/helpers'
import { useAppStore, useVueTorrentStore } from '@/stores'

defineProps<{
  entries: FsEntry[]
  isLoading: boolean
}>()
const emit = defineEmits<{ activateEntry: [FsEntry] }>()

const selectedName = defineModel<string | null>({ required: true })

const { t } = useI18nUtils()
const appStore = useAppStore()
const vuetorrentStore = useVueTorrentStore()
const { formatData } = useNumberFormatter()

// Make the table grow vertically, so that the dialog stays the same size (regardless of the number of entries).
const wrapperRef = useTemplateRef('wrapperRef')
const { height: wrapperHeight } = useElementSize(wrapperRef)

const sortBy = ref<{ key: string; order?: boolean | 'asc' | 'desc' }[]>([{ key: 'name', order: 'asc' }])

function numericCompare(a: number | undefined, b: number | undefined): number {
  if (a == null && b == null) return 0
  if (a == null) return -1
  if (b == null) return 1
  return comparators.numeric.asc(a, b)
}

function sizeOf(entry: FsEntry): number | undefined {
  return isFileEntry(entry) ? entry.size : undefined
}

// Custom sorting: directories are always grouped before files.
function makeEntrySort(key: string, compareValues: (a: FsEntry, b: FsEntry) => number) {
  return (a: FsEntry, b: FsEntry): number => {
    const aIsDir = isDirEntry(a) ? 0 : 1
    const bIsDir = isDirEntry(b) ? 0 : 1
    if (aIsDir !== bIsDir) {
      const order = sortBy.value.find(s => s.key === key)?.order
      const diff = aIsDir - bIsDir
      return order === 'desc' ? -diff : diff
    }
    return compareValues(a, b)
  }
}

const hasMetadataColumns = computed(() => appStore.usesQbit52)
const headers = computed(() => {
  const nameHeader = {
    title: t('dialogs.serverPathExplorer.column.name'),
    key: 'name',
    sortable: true,
    sortRaw: makeEntrySort('name', (a, b) => comparators.text.asc(a.name, b.name)),
  }
  if (!hasMetadataColumns.value) return [nameHeader]

  return [
    nameHeader,
    { title: t('dialogs.serverPathExplorer.column.size'), key: 'size', sortable: true, sortRaw: makeEntrySort('size', (a, b) => numericCompare(sizeOf(a), sizeOf(b))) },
    {
      title: t('dialogs.serverPathExplorer.column.modified'),
      key: 'last_modification_date',
      sortable: true,
      sortRaw: makeEntrySort('last_modification_date', (a, b) => numericCompare(a.last_modification_date, b.last_modification_date)),
    },
    {
      title: t('dialogs.serverPathExplorer.column.created'),
      key: 'creation_date',
      sortable: true,
      sortRaw: makeEntrySort('creation_date', (a, b) => numericCompare(a.creation_date, b.creation_date)),
    },
    {
      title: t('dialogs.serverPathExplorer.column.accessed'),
      key: 'last_access_date',
      sortable: true,
      sortRaw: makeEntrySort('last_access_date', (a, b) => numericCompare(a.last_access_date, b.last_access_date)),
    },
  ]
})

function rowIcon(entry: FsEntry) {
  return isDirEntry(entry) ? 'mdi-folder' : getFileIcon(entry.name)
}

function formatDateColumn(value: number | undefined) {
  return value != null ? formatTimeSec(value, vuetorrentStore.dateFormat) : ''
}

function selectRow(entry: FsEntry) {
  selectedName.value = selectedName.value === entry.name ? null : entry.name
}

function activateRow(entry: FsEntry) {
  emit('activateEntry', entry)
}
</script>

<template>
  <div ref="wrapperRef" class="vt-file-explorer-table-wrapper">
    <v-data-table-virtual
      v-model:sort-by="sortBy"
      :headers="headers"
      :items="entries"
      :loading="isLoading"
      :height="wrapperHeight"
      density="compact"
      fixed-header
      must-sort
      item-value="name">
      <template #item="{ internalItem, item, itemRef }">
        <v-data-table-row
          :ref="itemRef"
          :item="internalItem"
          class="vt-file-explorer-row"
          :class="{ 'vt-file-explorer-row--selected': selectedName === item.name }"
          @click="selectRow(item)"
          @dblclick="activateRow(item)">
          <template #[`item.name`]="{ item: rowItem }">
            <span class="vt-file-explorer-name">
              <v-icon :icon="rowIcon(rowItem)" class="mr-2" />
              {{ rowItem.name }}
            </span>
          </template>
          <template v-if="hasMetadataColumns" #[`item.size`]="{ item: rowItem }">
            {{ isFileEntry(rowItem) && rowItem.size != null ? formatData({ data: rowItem.size }) : '' }}
          </template>
          <template v-if="hasMetadataColumns" #[`item.last_modification_date`]="{ item: rowItem }">
            <span class="vt-file-explorer-date">{{ formatDateColumn(rowItem.last_modification_date) }}</span>
          </template>
          <template v-if="hasMetadataColumns" #[`item.creation_date`]="{ item: rowItem }">
            <span class="vt-file-explorer-date">{{ formatDateColumn(rowItem.creation_date) }}</span>
          </template>
          <template v-if="hasMetadataColumns" #[`item.last_access_date`]="{ item: rowItem }">
            <span class="vt-file-explorer-date">{{ formatDateColumn(rowItem.last_access_date) }}</span>
          </template>
        </v-data-table-row>
      </template>
      <template #no-data>
        {{ t('common.emptyList') }}
      </template>
    </v-data-table-virtual>
  </div>
</template>

<style scoped>
.vt-file-explorer-table-wrapper {
  flex: 1 1 auto;
  min-height: 0;
}

.vt-file-explorer-row {
  cursor: pointer;
}

.vt-file-explorer-row--selected {
  background-color: rgba(var(--v-theme-primary), 0.5);
}

.vt-file-explorer-name {
  display: inline-flex;
  align-items: center;
  white-space: nowrap;
}

.vt-file-explorer-date {
  white-space: nowrap;
}
</style>
