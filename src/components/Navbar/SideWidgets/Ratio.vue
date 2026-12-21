<script setup lang="ts">
import StringCard from './Cards/StringCard.vue'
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
    <StringCard
      orientation="row"
      class="grid-col-span-2"
      :title="t('navbar.side.ratio.global_ratio')"
      :value="maindataStore.serverState?.global_ratio ?? 0"
      color="ratio"
      icon="mdi-compare-horizontal" />
  </StatSection>
  <StringCard
    v-else
    orientation="row"
    :title="t('navbar.side.ratio.global_ratio')"
    :value="maindataStore.serverState?.global_ratio ?? 0"
    color="ratio"
    icon="mdi-compare-horizontal" />
</template>
