<script setup lang="ts">
import { useChipColor } from '@/composables'
import { useChipColorStore } from '@/stores'
import type { ChipColorKind } from '@/stores/chipColors'

defineProps<{
  kind: ChipColorKind
  name: string
}>()

const { getDefaultColor } = useChipColor()
const chipColorStore = useChipColorStore()
</script>

<template>
  <v-icon :icon="kind === 'tag' ? 'mdi-tag' : 'mdi-label'" class="opacity-100" :color="chipColorStore.getColor(kind, name) ?? getDefaultColor(kind, name)" />
</template>
