<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed, shallowRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useDisplay } from 'vuetify'
import ActiveFilters from './TopWidgets/ActiveFilters.vue'
import TopContainer from './TopWidgets/TopContainer.vue'
import TorrentSearchbar from '@/components/TorrentSearchbar.vue'
import { APP_BAR_CONTENT_HEIGHT, useSafeArea } from '@/composables'
import { useNavbarStore, useVueTorrentStore } from '@/stores'

const router = useRouter()
const { xs: isPhone } = useDisplay()
const { isDrawerOpen } = storeToRefs(useNavbarStore())
const vueTorrentStore = useVueTorrentStore()
const { top: safeAreaTop, appBarHeight } = useSafeArea()

// On phones the search field takes the whole row while it is being used
const isSearchFocused = shallowRef(false)
const isSearchExpanded = computed(() => isPhone.value && isSearchFocused.value)

// The field is unmounted when a phone is rotated, without necessarily losing focus first
watch(isPhone, () => (isSearchFocused.value = false))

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
    <div v-if="!isPhone" class="title-wrapper cursor-pointer" @click="goHome">
      <span
        class="brand-part"
        :class="{ 'text-accent': !vueTorrentStore.uiBrandPreColor }"
        :style="{ color: vueTorrentStore.uiBrandPreColor || undefined }"
        :title="vueTorrentStore.uiBrandPreText"
        >{{ vueTorrentStore.uiBrandPreText }}</span
      >
      <span class="brand-part" :style="{ color: vueTorrentStore.uiBrandPostColor || undefined }" :title="vueTorrentStore.uiBrandPostText">{{
        vueTorrentStore.uiBrandPostText
      }}</span>
    </div>

    <ActiveFilters v-if="!isPhone" />

    <TorrentSearchbar v-if="$vuetify.display.lgAndUp || isPhone" v-model:focused="isSearchFocused" bg-color="background" :flat="isPhone" :class="isPhone ? 'px-1' : 'px-6'" />
    <v-spacer v-else />

    <ActiveFilters v-if="isPhone && !isSearchExpanded" />

    <TopContainer v-if="!isSearchExpanded" />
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
  min-width: 0;
  width: min-content;
  padding: 0.4em;
  align-items: center;
  font-size: larger;
}

.brand-part {
  max-width: 12ch;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
