<script setup lang="ts">
import { useElementSize } from '@vueuse/core'
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, provide, ref } from 'vue'
import { VVirtualScroll } from 'vuetify/components/VVirtualScroll'
import { fileTreeKey } from './context'
import FileTreeNode from './FileTreeNode.vue'
import { UseFileTreeReturn } from '@/composables'
import { useDialogStore } from '@/stores'
import { TreeNode } from '@/types/vuetorrent'

const props = withDefaults(
  defineProps<{
    tree: UseFileTreeReturn
    showProgress?: boolean
    /** Listen to key presses on the whole document instead of only when the tree has the focus. */
    globalKeyboard?: boolean
    keyboardDisabled?: boolean
  }>(),
  { showProgress: true, globalKeyboard: false, keyboardDisabled: false }
)

provide(fileTreeKey, { tree: props.tree, showProgress: () => props.showProgress })

const { filter, flatTree, rightClickProperties } = props.tree
const dialogStore = useDialogStore()

const root = ref<HTMLElement>()
const scrollArea = ref<HTMLElement>()
const scrollView = ref<VVirtualScroll>()
const { height } = useElementSize(scrollArea)

const itemHeight = computed(() => (props.showProgress ? 68 : 64))

function openFilterDialog() {
  dialogStore.createDialog(
    defineAsyncComponent(() => import('@/components/Dialogs/ContentFilterDialog.vue')),
    {
      files: props.tree.getFiles,
      setPriority: props.tree.setPriority,
    }
  )
}

async function onRightClick(e: MouseEvent, node: TreeNode) {
  if (rightClickProperties.isVisible) {
    rightClickProperties.isVisible = false
    await nextTick()
  }

  props.tree.openContextMenu(e, node)
}

function onKeydown(e: KeyboardEvent) {
  if (props.keyboardDisabled) return

  const result = props.tree.handleKeyboard(e)
  if (result.handled && result.moved) {
    scrollView.value?.scrollToIndex(Math.max(0, result.cursor - Math.floor(height.value / itemHeight.value / 2)))
  }
}

onMounted(() => {
  if (props.globalKeyboard) document.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
})

defineExpose({ root })
</script>

<template>
  <div ref="root" class="vt-file-tree" tabindex="-1" @keydown="!globalKeyboard && onKeydown($event)">
    <div class="mt-2 mx-3 d-flex flex-gap align-center vt-file-tree-toolbar" @keydown.stop>
      <v-text-field v-model="filter" hide-details clearable :placeholder="$t('torrentDetail.content.filter_placeholder')" />

      <v-tooltip :text="$t('torrentDetail.content.filter.activator')" location="bottom">
        <template #activator="{ props: tooltipProps }">
          <v-btn v-bind="tooltipProps" icon="mdi-select-multiple" color="primary" @click="openFilterDialog" />
        </template>
      </v-tooltip>

      <slot name="toolbar-append" />
    </div>

    <div ref="scrollArea" class="vt-file-tree-body">
      <v-virtual-scroll ref="scrollView" :items="flatTree" :height="height" :item-height="itemHeight" class="pa-2">
        <template #default="{ item }">
          <FileTreeNode :node="item" @right-click="onRightClick" />
        </template>
      </v-virtual-scroll>
    </div>
  </div>
</template>

<style scoped>
.vt-file-tree {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  outline: none;
}

.vt-file-tree-toolbar {
  flex: none;
}

.vt-file-tree-body {
  flex: 1 1 0;
  min-height: 0;
}
</style>
