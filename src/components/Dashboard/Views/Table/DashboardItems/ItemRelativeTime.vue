<script setup lang="ts">
import { useRelativeTime } from '@/composables'
import { Torrent } from '@/types/vuetorrent'

const props = defineProps<{ torrent: Torrent; value: (t: Torrent) => number }>()

const relativeTime = useRelativeTime(() => props.value(props.torrent))
</script>

<template>
  <td class="text-no-wrap">
    {{ relativeTime }}
  </td>
</template>
