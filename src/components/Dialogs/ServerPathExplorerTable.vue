<script setup lang="ts">
import { useElementSize } from '@vueuse/core'
import { computed, useTemplateRef } from 'vue'
import { useI18nUtils, useNumberFormatter } from '@/composables'
import { isDirEntry, isFileEntry, type FsEntry } from '@/composables/ServerDirectoryFetcher'
import { comparators, formatTimeSec, getFileIcon } from '@/helpers'
import { useAppStore, useVueTorrentStore } from '@/stores'

const props = defineProps<{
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

// Directories first, then alphabetically by name.
function compareEntries(a: FsEntry, b: FsEntry): number {
  const aIsDir = isDirEntry(a)
  const bIsDir = isDirEntry(b)
  if (aIsDir !== bIsDir) return aIsDir ? -1 : 1
  return comparators.text.asc(a.name, b.name)
}

const sortedEntries = computed(() => [...props.entries].sort(compareEntries))

const hasMetadataColumns = computed(() => appStore.usesQbit52)
const headers = computed(() => {
  const nameHeader = { title: t('dialogs.serverPathVisualBrowser.column.name'), key: 'name', sortable: false }
  if (!hasMetadataColumns.value) return [nameHeader]

  return [
    nameHeader,
    { title: t('dialogs.serverPathVisualBrowser.column.size'), key: 'size', sortable: false },
    { title: t('dialogs.serverPathVisualBrowser.column.modified'), key: 'last_modification_date', sortable: false },
    { title: t('dialogs.serverPathVisualBrowser.column.created'), key: 'creation_date', sortable: false },
    { title: t('dialogs.serverPathVisualBrowser.column.accessed'), key: 'last_access_date', sortable: false },
  ]
})

function rowIcon(entry: FsEntry) {
  return isDirEntry(entry) ? 'mdi-folder' : getFileIcon(entry.name)
}

function formatDateColumn(value: number | undefined) {
  return value != null ? formatTimeSec(value, vuetorrentStore.dateFormat) : ''
}

// Wrap only on spaces.
function dateColumnWords(value: number | undefined) {
  return formatDateColumn(value).split(' ')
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
    <v-data-table-virtual :headers="headers" :items="sortedEntries" :loading="isLoading" :height="wrapperHeight" density="compact" fixed-header item-value="name">
      <template #item="{ internalItem, item }">
        <v-data-table-row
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
            <span v-for="(word, i) in dateColumnWords(rowItem.last_modification_date)" :key="i" class="vt-file-explorer-date-word">{{ word }}</span>
          </template>
          <template v-if="hasMetadataColumns" #[`item.creation_date`]="{ item: rowItem }">
            <span v-for="(word, i) in dateColumnWords(rowItem.creation_date)" :key="i" class="vt-file-explorer-date-word">{{ word }}</span>
          </template>
          <template v-if="hasMetadataColumns" #[`item.last_access_date`]="{ item: rowItem }">
            <span v-for="(word, i) in dateColumnWords(rowItem.last_access_date)" :key="i" class="vt-file-explorer-date-word">{{ word }}</span>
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

/* Wrap only on spaces. */

.vt-file-explorer-name {
  display: inline-flex;
  align-items: center;
  white-space: nowrap;
}

.vt-file-explorer-date-word {
  white-space: nowrap;
}

.vt-file-explorer-date-word:not(:last-child)::after {
  content: ' ';
  white-space: normal;
}
</style>
