<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useDisplay } from 'vuetify'
import { VVirtualScroll } from 'vuetify/components/VVirtualScroll'
import ContentNode from './ContentNode.vue'
import { useSafeArea } from '@/composables'
import { useContentStore, useDialogStore } from '@/stores'
import { Torrent, TreeNode } from '@/types/vuetorrent'

const props = defineProps<{ torrent: Torrent; isActive: boolean }>()

const { height: deviceHeight } = useDisplay()
const { appBarHeight } = useSafeArea()
const contentStore = useContentStore()
const { rightClickProperties, filenameFilter, flatTree, internalSelection, selectedNodes, lastSelected, timerForcedPause, isTimerActive } = storeToRefs(contentStore)
const dialogStore = useDialogStore()

const scrollView = ref<VVirtualScroll>()

const height = computed(() => {
  // 48px for the tabs and page title
  // the app bar (toolbar + safe area)
  // 12px for the padding (top and bottom)
  // 56px for the filter text field
  // 8px for its top margin
  return deviceHeight.value - 48 * 2 - appBarHeight.value - 12 * 2 - 56 - 8
})

async function onRightClick(e: MouseEvent, node: TreeNode) {
  if (rightClickProperties.value.isVisible) {
    rightClickProperties.value.isVisible = false
    await nextTick()
  }

  Object.assign(rightClickProperties.value, {
    target: node.fullName,
    isVisible: true,
    offset: [e.pageX, e.pageY],
  })

  if (internalSelection.value.size <= 1) {
    internalSelection.value = new Set([node.fullName])
    lastSelected.value = node.fullName
  }
}

watch(
  () => props.isActive,
  isActive => {
    if (isActive && !timerForcedPause.value) contentStore.resumeFileTreeTimer()
    else contentStore.pauseFileTreeTimer()
  },
  {
    immediate: true,
  }
)

onMounted(() => {
  document.addEventListener('keydown', handleKeyboardInput)
})
onBeforeUnmount(() => {
  contentStore.$reset()
  document.removeEventListener('keydown', handleKeyboardInput)
})

function pause() {
  timerForcedPause.value = true
  contentStore.pauseFileTreeTimer()
}

function resume() {
  timerForcedPause.value = false
  contentStore.resumeFileTreeTimer()
}

function openFilterDialog() {
  dialogStore.createDialog(defineAsyncComponent(() => import('@/components/Dialogs/ContentFilterDialog.vue')))
}

function handleKeyboardInput(e: KeyboardEvent) {
  enum KeyNames {
    ArrowUp = 'ArrowUp',
    ArrowDown = 'ArrowDown',
    ArrowLeft = 'ArrowLeft',
    ArrowRight = 'ArrowRight',
    Spacebar = ' ',
    PageUp = 'PageUp',
    PageDown = 'PageDown',
  }

  const pressedKey = e.key as KeyNames
  if (dialogStore.hasActiveDialog || !Object.values(KeyNames).includes(pressedKey)) {
    return false
  }

  e.preventDefault()
  const oldCursor = flatTree.value.findIndex(node => node.fullName === lastSelected.value)
  let newCursor = oldCursor

  switch (pressedKey) {
    case KeyNames.ArrowUp:
      if (oldCursor > 0) {
        newCursor--
      }
      break
    case KeyNames.PageUp:
      if (oldCursor > 0) {
        newCursor = Math.max(0, oldCursor - 5)
      }
      break
    case KeyNames.ArrowDown:
      if (oldCursor < flatTree.value.length - 1) {
        newCursor++
      }
      break
    case KeyNames.PageDown:
      if (oldCursor < flatTree.value.length - 1) {
        newCursor = Math.min(flatTree.value.length - 1, oldCursor + 5)
      }
      break
    case KeyNames.ArrowLeft:
      contentStore.closeNode(e, flatTree.value[oldCursor])
      newCursor = flatTree.value.findIndex(node => node.fullName === lastSelected.value)
      break
    case KeyNames.ArrowRight:
      contentStore.openNode(e, flatTree.value[oldCursor])
      break
    case KeyNames.Spacebar:
      void contentStore.toggleFileSelection(...selectedNodes.value)
      break
  }

  if (oldCursor !== newCursor) {
    lastSelected.value = flatTree.value[newCursor].fullName
    internalSelection.value = new Set([lastSelected.value])
    scrollView.value?.scrollToIndex(Math.max(0, newCursor - Math.floor(height.value / 68 / 2)))
  }

  return true
}
</script>

<template>
  <v-card>
    <div class="mt-2 mx-3 d-flex flex-gap align-center">
      <v-text-field v-model="filenameFilter" hide-details clearable :placeholder="$t('torrentDetail.content.filter_placeholder')" @keydown.stop />

      <v-tooltip :text="$t('torrentDetail.content.filter.activator')" location="bottom">
        <template #activator="{ props: tooltipProps }">
          <v-btn v-bind="tooltipProps" icon="mdi-select-multiple" color="primary" @click="openFilterDialog" />
        </template>
      </v-tooltip>

      <v-tooltip :text="isTimerActive ? $t('common.pause') : $t('common.resume')" location="bottom">
        <template #activator="{ props: tooltipProps }">
          <v-btn v-bind="tooltipProps" :icon="isTimerActive ? 'mdi-timer-pause' : 'mdi-timer-play'" color="primary" @click="isTimerActive ? pause() : resume()" />
        </template>
      </v-tooltip>
    </div>

    <v-virtual-scroll ref="scrollView" :items="flatTree" :height="height" item-height="68" class="pa-2">
      <template #default="{ item }">
        <ContentNode :node="item" @right-click="onRightClick" />
      </template>
    </v-virtual-scroll>
  </v-card>
</template>
