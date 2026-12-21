<script setup lang="ts">
import { DurationUnitType } from 'dayjs/plugin/duration'
import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import InfoBase from './InfoBase.vue'
import { useI18nUtils, useShareLimitFormatter } from '@/composables'
import { formatDuration } from '@/helpers'
import { useTorrentDetailStore, useVueTorrentStore } from '@/stores'
import { Torrent } from '@/types/vuetorrent'

const props = defineProps<{ torrent: Torrent }>()

const { t } = useI18nUtils()
const { properties } = storeToRefs(useTorrentDetailStore())
const { durationFormat } = storeToRefs(useVueTorrentStore())
const { formatSeedingTimeLimit, formatInactiveSeedingTimeLimit } = useShareLimitFormatter()

function duration(value: number, unit: DurationUnitType) {
  return value > 0 ? formatDuration(value, unit, durationFormat.value) : t('common.NA')
}

const torrentValues = computed<{ title: string; text: string }[]>(() => [
  { title: 'seeding_time', text: duration(props.torrent.seeding_time, 's') },
  { title: 'seeding_time_limit', text: formatSeedingTimeLimit(props.torrent) },
  { title: 'inactive_seeding_time_limit', text: formatInactiveSeedingTimeLimit(props.torrent) },
  { title: 'time_active', text: duration(props.torrent.time_active, 's') },
  { title: 'time_inactive', text: duration(props.torrent.last_activity > 0 ? Math.floor(Date.now() / 1000) - props.torrent.last_activity : 0, 's') },
  { title: 'reannounce', text: duration(properties.value?.reannounce ?? 0, 's') },
])
</script>

<template>
  <v-expansion-panel :title="$t('torrentDetail.info.duration_values')">
    <v-expansion-panel-text>
      <v-row>
        <InfoBase v-for="ppt in torrentValues" :key="ppt.title">
          <template #title>
            {{ $t(`torrent.properties.${ppt.title}`) }}
          </template>
          <template #text>
            {{ ppt.text }}
          </template>
        </InfoBase>
      </v-row>
    </v-expansion-panel-text>
  </v-expansion-panel>
</template>
