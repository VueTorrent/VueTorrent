<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed, defineAsyncComponent, ref, watch, type Component } from 'vue'
import BottomActions from './SideWidgets/BottomActions.vue'
import { useDashboardStore, useNavbarStore, useSidebarStore } from '@/stores'
import { SidebarWidget } from '@/types/vuetorrent'

const CurrentSpeed = defineAsyncComponent(() => import('./SideWidgets/CurrentSpeed.vue'))
const SpeedGraph = defineAsyncComponent(() => import('./SideWidgets/SpeedGraph.vue'))
const TransferStats = defineAsyncComponent(() => import('./SideWidgets/TransferStats.vue'))
const FreeSpace = defineAsyncComponent(() => import('./SideWidgets/FreeSpace.vue'))
const PerformanceStats = defineAsyncComponent(() => import('./SideWidgets/PerformanceStats.vue'))
const ConnectionStats = defineAsyncComponent(() => import('./SideWidgets/ConnectionStats.vue'))
const Filters = defineAsyncComponent(() => import('./SideWidgets/Filters.vue'))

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

const components: Record<string, Component> = {
  CurrentSpeed,
  SpeedGraph,
  TransferStats,
  FreeSpace,
  PerformanceStats,
  ConnectionStats,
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
</script>

<template>
  <v-navigation-drawer v-model="isDrawerOpen" class="ios-padding" :location="isDrawerRight ? 'right' : 'left'" color="navbar" disable-route-watcher>
    <v-list v-if="hasBeenOpened" class="clean-px px-2 pt-0">
      <v-list-item v-for="widget in orderedWidgets" :key="widget.name">
        <component :is="components[widget.name]" />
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
