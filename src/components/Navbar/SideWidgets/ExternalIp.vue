<script setup lang="ts">
import { computed } from 'vue'
import StringCard from './Cards/StringCard.vue'
import StatSection from './StatSection.vue'
import { useI18nUtils } from '@/composables'
import { useExternalIpStore, useVueTorrentStore } from '@/stores'

const { t } = useI18nUtils()
const externalIpStore = useExternalIpStore()
const vueTorrentStore = useVueTorrentStore()

const addresses = computed(() => [externalIpStore.externalIp, externalIpStore.externalIpV6].filter((address): address is string => !!address))
const ip = computed(() => (addresses.value.length > 0 ? addresses.value : '-'))

const location = computed(() => {
  if (!vueTorrentStore.fetchExternalIpInfo) return t('dialogs.connectionStatus.fetch_disabled')
  return externalIpStore.geoDetails || '-'
})
const locationColor = computed(() => {
  if (!vueTorrentStore.fetchExternalIpInfo) return ''
  return externalIpStore.geoDetails ? '' : 'warning'
})
</script>

<template>
  <StatSection columns="2">
    <StringCard
      class="grid-col-span-2"
      orientation="row"
      :title="t('navbar.side.external_ip.ip')"
      :value="ip"
      :color="addresses.length > 0 ? '' : 'warning'"
      icon="mdi-ip-network-outline" />
    <StringCard class="grid-col-span-2" orientation="row" :title="t('navbar.side.external_ip.location')" :value="location" :color="locationColor" icon="mdi-map-marker-outline" />
  </StatSection>
</template>
