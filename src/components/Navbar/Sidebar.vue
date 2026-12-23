<script setup lang="ts">
import { useTimeoutFn } from '@vueuse/core'
import { storeToRefs } from 'pinia'
import { computed, defineAsyncComponent, onMounted, ref, watch, type Component } from 'vue'
import BottomActions from './SideWidgets/BottomActions.vue'
import StatSection from './SideWidgets/StatSection.vue'
import { useDashboardStore, useNavbarStore, useSidebarStore } from '@/stores'
import { SidebarWidget } from '@/types/vuetorrent'

const loaders = {
  CurrentSpeed: () => import('./SideWidgets/CurrentSpeed.vue'),
  SpeedGraph: () => import('./SideWidgets/SpeedGraph.vue'),
  TransferStats: () => import('./SideWidgets/TransferStats.vue'),
  Ratio: () => import('./SideWidgets/Ratio.vue'),
  FreeSpace: () => import('./SideWidgets/FreeSpace.vue'),
  PerformanceStats: () => import('./SideWidgets/PerformanceStats.vue'),
  ConnectionStats: () => import('./SideWidgets/ConnectionStats.vue'),
  ExternalIp: () => import('./SideWidgets/ExternalIp.vue'),
  Filters: () => import('./SideWidgets/Filters.vue'),
}

const CurrentSpeed = defineAsyncComponent(loaders.CurrentSpeed)
const SpeedGraph = defineAsyncComponent(loaders.SpeedGraph)
const TransferStats = defineAsyncComponent(loaders.TransferStats)
const Ratio = defineAsyncComponent(loaders.Ratio)
const FreeSpace = defineAsyncComponent(loaders.FreeSpace)
const PerformanceStats = defineAsyncComponent(loaders.PerformanceStats)
const ConnectionStats = defineAsyncComponent(loaders.ConnectionStats)
const ExternalIp = defineAsyncComponent(loaders.ExternalIp)
const Filters = defineAsyncComponent(loaders.Filters)

const dashboardStore = useDashboardStore()
const { isDrawerOpen } = storeToRefs(useNavbarStore())
const { sidebarWidgets, isDrawerRight, filters } = storeToRefs(useSidebarStore())

// The drawer keeps its content mounted while it is closed, which is how it starts on mobile. Every widget is a separate chunk, so
// wait until the drawer has been opened once instead of fetching a dozen files that nobody can see, ahead of the torrent data.
// Once opened it stays mounted, so closing and reopening it costs nothing.
const hasBeenOpened = ref(isDrawerOpen.value)
watch(isDrawerOpen, isOpen => {
  if (isOpen) hasBeenOpened.value = true
})

// Download the widgets in the background once the page has had time to load its data, so that the first time the drawer is opened they are
// already there and it doesn't fill in while it slides open. Importing them only fetches the code, it doesn't mount anything.
const PREFETCH_DELAY_MS = 2500
function loadWidgets() {
  Object.values(loaders).forEach(load => void load().catch(() => undefined))
}
const { start: prefetchWidgets } = useTimeoutFn(
  () => {
    // Safari has no requestIdleCallback
    if ('requestIdleCallback' in window) window.requestIdleCallback(loadWidgets)
    else loadWidgets()
  },
  PREFETCH_DELAY_MS,
  { immediate: false }
)
onMounted(() => {
  if (!hasBeenOpened.value) prefetchWidgets()
})

const components: Record<string, Component> = {
  CurrentSpeed,
  SpeedGraph,
  TransferStats,
  Ratio,
  FreeSpace,
  PerformanceStats,
  ConnectionStats,
  ExternalIp,
  Filters,
}

const orderedWidgets = computed(() => {
  return sidebarWidgets.value.filter((widget: SidebarWidget) => {
    if (widget.name === 'Filters') {
      return widget.active && filters.value.some(f => f.active)
    }
    return widget.active
  })
})

// Widgets rendering a single half-width card are paired up when adjacent, so that e.g. an enabled Ratio and
// Free Space share a row instead of each leaving half of the sidebar empty. A lone widget falls back to a
// full-width card inside its own section.
const SINGLE_CARD_WIDGETS = new Set(['Ratio', 'FreeSpace'])

const groupedWidgets = computed(() => {
  const groups: SidebarWidget[][] = []
  orderedWidgets.value.forEach(widget => {
    const previous = groups.at(-1)
    if (previous?.length === 1 && SINGLE_CARD_WIDGETS.has(previous[0].name) && SINGLE_CARD_WIDGETS.has(widget.name)) {
      previous.push(widget)
    } else {
      groups.push([widget])
    }
  })
  return groups
})
</script>

<template>
  <v-navigation-drawer v-model="isDrawerOpen" class="ios-padding" :location="isDrawerRight ? 'right' : 'left'" color="navbar" disable-route-watcher>
    <v-list v-if="hasBeenOpened" class="clean-px px-2 pt-0">
      <v-list-item v-for="group in groupedWidgets" :key="group.map(({ name }) => name).join(' ')">
        <StatSection v-if="group.length > 1" columns="2">
          <component :is="components[group[0].name]" bare />
          <component :is="components[group[1].name]" bare />
        </StatSection>
        <component :is="components[group[0].name]" v-else />
      </v-list-item>

      <v-list-item density="compact" class="d-flex justify-center text-accent text-select">
        {{ dashboardStore.torrentCountString }}
      </v-list-item>
    </v-list>
    <template #append>
      <BottomActions />
    </template>
  </v-navigation-drawer>
</template>

<style scoped lang="scss">
.clean-px > * {
  padding-inline: 0;
}
</style>
