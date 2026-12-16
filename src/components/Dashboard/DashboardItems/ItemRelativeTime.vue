<script setup lang="ts">
import { useRelativeTime } from '@/composables'
import { Torrent } from '@/types/vuetorrent'

const props = defineProps<{ torrent: Torrent; titleKey: string; value: (t: Torrent) => number }>()

const relativeTime = useRelativeTime(() => props.value(props.torrent))
</script>

<template>
  <div class="d-flex flex-column">
    <div v-if="titleKey" class="text-caption text-grey">
      {{ $t(titleKey) }}
    </div>
    <div>
      <span>{{ relativeTime }}</span>
    </div>
  </div>
</template>
