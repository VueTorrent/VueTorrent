<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { useRouter } from 'vue-router'
import ActiveFilters from './TopWidgets/ActiveFilters.vue'
import TopContainer from './TopWidgets/TopContainer.vue'
import TorrentSearchbar from '@/components/TorrentSearchbar.vue'
import { APP_BAR_CONTENT_HEIGHT, useSafeArea } from '@/composables'
import { useNavbarStore } from '@/stores'

const router = useRouter()
const { isDrawerOpen } = storeToRefs(useNavbarStore())
const { top: safeAreaTop, appBarHeight } = useSafeArea()

function toggleDrawer() {
  isDrawerOpen.value = !isDrawerOpen.value
}

function goHome() {
  void router.push({ name: 'dashboard' })
}
</script>

<template>
  <v-app-bar class="app-bar" :height="appBarHeight" :style="{ paddingTop: `${safeAreaTop}px`, '--app-bar-content-height': `${APP_BAR_CONTENT_HEIGHT}px` }">
    <v-app-bar-nav-icon @click="toggleDrawer" />
    <div class="title-wrapper cursor-pointer" @click="goHome">
      <span v-if="$vuetify.display.smAndUp" class="text-accent">Vue</span>
      <span v-if="$vuetify.display.smAndUp">Torrent</span>
    </div>

    <ActiveFilters />

    <TorrentSearchbar v-if="$vuetify.display.lgAndUp" bg-color="background" class="px-6" />
    <v-spacer v-else />

    <TopContainer />
  </v-app-bar>
</template>

<style scoped lang="scss">
/*
 * The bar extends under the OS status bar (iOS standalone PWA): Vuetify is told the full height so <v-main> starts below it,
 * and the safe area is applied as padding so that the content row keeps its usual height.
 */
.app-bar :deep(.v-toolbar__content) {
  height: var(--app-bar-content-height) !important;
}

.title-wrapper {
  display: inline-flex;
  width: min-content;
  padding: 0.4em;
  align-items: center;
  font-size: larger;
}
</style>
