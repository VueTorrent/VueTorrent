<script setup lang="ts">
import { useTagColor } from '@/composables'
import { useChipColorStore } from '@/stores'

defineProps<{
  tag: string
}>()

const { getDefaultTagColor } = useTagColor()
const chipColorStore = useChipColorStore()
</script>

<template>
  <v-icon icon="mdi-tag" class="opacity-100" :color="chipColorStore.getColor('tag', tag) ?? getDefaultTagColor(tag)" />
</template>
