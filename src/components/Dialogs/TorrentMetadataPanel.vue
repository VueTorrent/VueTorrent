<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import { useI18nUtils } from '@/composables'
import { FilePriority } from '@/constants/qbit'
import { formatData, formatTimeSec } from '@/helpers'
import { useVueTorrentStore } from '@/stores'
import { TorrentMetadata } from '@/types/qbit/models'
import { FileTreeSource } from '@/types/vuetorrent'

const props = defineProps<{
  metadata: TorrentMetadata
  files: FileTreeSource[]
}>()

const { t } = useI18nUtils()
const { dateFormat, useBinarySize } = storeToRefs(useVueTorrentStore())

function formatSize(files: FileTreeSource[]) {
  return formatData(
    files.reduce((total, file) => total + file.size, 0),
    useBinarySize.value,
    'B'
  )
}

const selectedSize = computed(() => formatSize(props.files.filter(file => file.priority !== FilePriority.DO_NOT_DOWNLOAD)))
const totalSize = computed(() => formatSize(props.files))

const values = computed(() => {
  const { metadata } = props
  const { pieces_num, piece_length, private: isPrivate } = metadata.info
  return [
    { title: t('torrent.properties.infohash_v1'), value: metadata.infohash_v1 },
    { title: t('torrent.properties.infohash_v2'), value: metadata.infohash_v2 },
    { title: t('torrent.properties.private'), value: isPrivate === undefined ? undefined : t(isPrivate ? 'common.yes' : 'common.no') },
    {
      title: t('dialogs.preview.metadata.pieces'),
      value: pieces_num && piece_length ? `${pieces_num} x ${formatData(piece_length, true, 'B')}` : undefined,
    },
    { title: t('torrent.properties.created_by'), value: metadata.created_by },
    {
      title: t('torrent.properties.creation_date'),
      value: metadata.creation_date && metadata.creation_date > 0 ? formatTimeSec(metadata.creation_date, dateFormat.value) : undefined,
    },
    { title: t('torrent.properties.comment'), value: metadata.comment },
    { title: t('dialogs.preview.metadata.trackers'), value: metadata.trackers?.map(tracker => tracker.url).join('\n') },
    { title: t('dialogs.preview.metadata.web_seeds'), value: metadata.webseeds?.join('\n') },
  ].filter(entry => !!entry.value)
})
</script>

<template>
  <v-expansion-panels>
    <v-expansion-panel>
      <v-expansion-panel-title>
        {{ t('dialogs.preview.metadata.summary', { selected: selectedSize, total: totalSize, n: files.length }, files.length) }}
      </v-expansion-panel-title>
      <v-expansion-panel-text>
        <dl class="metadata-list">
          <template v-for="entry in values" :key="entry.title">
            <dt class="text-medium-emphasis">{{ entry.title }}</dt>
            <dd>{{ entry.value }}</dd>
          </template>
        </dl>
      </v-expansion-panel-text>
    </v-expansion-panel>
  </v-expansion-panels>
</template>

<style scoped lang="scss">
.metadata-list {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 4px 16px;
  max-height: 30vh;
  overflow: auto;

  dd {
    white-space: pre-line;
    overflow-wrap: anywhere;
  }
}
</style>
