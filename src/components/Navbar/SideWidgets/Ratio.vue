<script setup lang="ts">
import StringCard from './Cards/StringCard.vue'
import StatSection from './StatSection.vue'
import { useI18nUtils } from '@/composables'
import { useMaindataStore } from '@/stores'

const { t } = useI18nUtils()
const maindataStore = useMaindataStore()
</script>

<template>
  <StatSection columns="2">
    <StringCard orientation="row" :title="t('navbar.side.ratio.global_ratio')" :value="maindataStore.serverState?.global_ratio ?? 0" color="ratio" icon="mdi-compare-horizontal" />
  </StatSection>
</template>
