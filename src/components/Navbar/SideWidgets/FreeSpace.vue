<script setup lang="ts">
import DataCard from './Cards/DataCard.vue'
import StatSection from './StatSection.vue'
import { useI18nUtils } from '@/composables'
import { useMaindataStore } from '@/stores'

// When `bare`, only the card is rendered, so the sidebar can place it in a shared grid with another widget.
defineProps<{ bare?: boolean }>()

const { t } = useI18nUtils()
const maindataStore = useMaindataStore()
</script>

<template>
  <StatSection v-if="!bare" columns="2">
    <DataCard
      orientation="row"
      class="grid-col-span-2"
      :title="t('navbar.side.free_space.free_space_on_disk')"
      :value="maindataStore.serverState?.free_space_on_disk ?? 0"
      color="upload"
      icon="mdi-chart-donut" />
  </StatSection>
  <DataCard
    v-else
    orientation="row"
    :title="t('navbar.side.free_space.free_space_on_disk')"
    :value="maindataStore.serverState?.free_space_on_disk ?? 0"
    color="upload"
    icon="mdi-chart-donut" />
</template>
