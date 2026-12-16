<script setup lang="ts">
import { ApexOptions } from 'apexcharts'
import { storeToRefs } from 'pinia'
import { computed, ref, watch } from 'vue'
import VueApexCharts from 'vue3-apexcharts'
import { useTheme } from 'vuetify'
import { useI18nUtils, useNumberFormatter } from '@/composables'
import dayjs from '@/plugins/dayjs'
import { useMaindataStore, useNavbarStore, useVueTorrentStore } from '@/stores'

const { t } = useI18nUtils()
const { formatSpeed } = useNumberFormatter()
const theme = useTheme()

const { serverState } = storeToRefs(useMaindataStore())
const navbarStore = useNavbarStore()
const { isDrawerOpen } = storeToRefs(navbarStore)
const vuetorrentStore = useVueTorrentStore()

const chartOptions: ApexOptions = {
  chart: {
    sparkline: {
      enabled: true,
    },
    animations: {
      enabled: false,
    },
  },
  colors: [theme.current.value.colors.upload as string, theme.current.value.colors.download as string],
  stroke: {
    show: true,
    curve: 'smooth',
    lineCap: 'round',
    width: 3,
    dashArray: [20, 20, 0, 0],
  },
  fill: {
    type: 'gradient',
    gradient: {
      shade: 'dark',
      type: 'vertical',
      shadeIntensity: 0.5,
      opacityFrom: [0, 0, 0.6, 0.6],
      opacityTo: [0, 0, 0.5, 0.5],
      stops: [0, 50, 100],
    },
  },
  tooltip: {
    fixed: {
      enabled: true,
      position: 'topLeft',
    },
    theme: 'dark',
    x: {
      formatter: (value: number) => {
        return dayjs(value).fromNow()
      },
    },
    y: {
      formatter: (value: number) => {
        return formatSpeed({ speed: value })
      },
    },
  },
}

const downloadLimitSerie = computed(() => navbarStore.downloadData.map(([x]) => [x, serverState.value?.dl_rate_limit]))
const uploadLimitSerie = computed(() => navbarStore.uploadData.map(([x]) => [x, serverState.value?.up_rate_limit]))

const liveSeries = computed(() => [
  {
    name: t('navbar.side.speed_graph.upload_limit_label'),
    data: vuetorrentStore.displayGraphLimits && serverState.value?.up_rate_limit ? uploadLimitSerie.value : [],
  },
  {
    name: t('navbar.side.speed_graph.download_limit_label'),
    data: vuetorrentStore.displayGraphLimits && serverState.value?.dl_rate_limit ? downloadLimitSerie.value : [],
  },
  {
    name: t('navbar.side.speed_graph.upload_label'),
    data: navbarStore.uploadData,
  },
  {
    name: t('navbar.side.speed_graph.download_label'),
    data: navbarStore.downloadData,
  },
])

// ApexCharts redraws the whole SVG on every update. The drawer keeps this widget mounted while it is closed (the default on mobile),
// so don't feed it new data while nobody can see it: it catches up in one go as soon as the drawer opens.
const series = ref(liveSeries.value)
watch(
  [liveSeries, isDrawerOpen],
  ([newSeries, isOpen]) => {
    if (isOpen) series.value = newSeries
  },
  { flush: 'post' }
)
</script>

<template>
  <VueApexCharts ref="chart" type="area" :options="chartOptions" :series="series" />
</template>

<style scoped></style>
