<script setup lang="ts">
import { useTagColor } from '@/composables'

const props = defineProps<{
  tag: string
}>()

/** `null` when the tag has no custom color. */
const color = defineModel<string | null>({ required: true })

const { getDefaultTagColor } = useTagColor()
</script>

<template>
  <v-color-picker :model-value="color ?? getDefaultTagColor(props.tag)" class="mx-auto" elevation="0" mode="hex" :modes="['hex']" @update:model-value="color = $event" />
</template>
