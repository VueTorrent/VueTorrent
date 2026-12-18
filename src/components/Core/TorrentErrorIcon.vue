<script setup lang="ts">
import { computed } from 'vue'
import { useI18nUtils } from '@/composables'

const props = defineProps<{ error?: string }>()

const { getTorrentErrorString } = useI18nUtils()

const text = computed(() => getTorrentErrorString(props.error))
</script>

<template>
  <v-tooltip v-if="text" location="top" max-width="400">
    <template #activator="{ props: tooltipProps }">
      <v-icon v-bind="tooltipProps" class="torrent-error-icon ms-1" icon="mdi-information-outline" size="small" />
    </template>
    <span class="text-pre-wrap">{{ text }}</span>
  </v-tooltip>
</template>
