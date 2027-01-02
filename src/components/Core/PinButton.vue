<script setup lang="ts">
import { useI18nUtils } from '@/composables'

defineProps<{
  pinned: boolean
  pinLabel?: string
  unpinLabel?: string
}>()

defineEmits<{
  toggle: []
}>()

const { t } = useI18nUtils()
</script>

<template>
  <!-- The row holding the button must not react to it. -->
  <v-btn
    :icon="pinned ? 'mdi-star' : 'mdi-star-outline'"
    :aria-label="pinned ? (unpinLabel ?? t('common.unpin')) : (pinLabel ?? t('common.pin'))"
    :aria-pressed="pinned"
    density="comfortable"
    size="small"
    variant="text"
    @click.stop="$emit('toggle')"
    @pointerdown.stop
    @keydown.enter.stop />
</template>
