<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, provide, ref } from 'vue'
import { fileTreeKey } from './context'
import FileTreeNode from './FileTreeNode.vue'
import TreeView from '@/components/Core/TreeView.vue'
import { fileTreeNodeAccessors, useI18nUtils, UseFileTreeReturn } from '@/composables'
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

const { filter, downloadStatusFilter, openedItems, internalSelection, rightClickProperties } = props.tree
const dialogStore = useDialogStore()
const { t } = useI18nUtils()

const root = ref<HTMLElement>()

const roots = computed(() => [props.tree.tree.value])
const itemHeight = computed(() => (props.showProgress ? 68 : 64))
const downloadStatusItems = computed(() => [
  { title: t('torrentDetail.content.downloadStatus.all'), value: 'all' },
  { title: t('torrentDetail.content.downloadStatus.completed'), value: 'completed' },
  { title: t('torrentDetail.content.downloadStatus.partial'), value: 'partial' },
  { title: t('torrentDetail.content.downloadStatus.notDownloaded'), value: 'notDownloaded' },
])

const keyboardMode = computed(() => (props.keyboardDisabled ? 'off' : props.globalKeyboard ? 'global' : 'local'))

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

defineExpose({ root })
</script>

<template>
  <div ref="root" class="vt-file-tree">
    <div class="mt-2 mx-3 d-flex flex-gap align-center vt-file-tree-toolbar" @keydown.stop>
      <v-text-field v-model="filter" hide-details clearable :placeholder="$t('torrentDetail.content.filter_placeholder')" />

      <v-tooltip :text="$t('torrentDetail.content.filter.activator')" location="bottom">
        <template #activator="{ props: tooltipProps }">
          <v-btn v-bind="tooltipProps" icon="mdi-select-multiple" color="primary" @click="openFilterDialog" />
        </template>
      </v-tooltip>

      <v-select
        v-if="showProgress"
        v-model="downloadStatusFilter"
        :items="downloadStatusItems"
        :label="t('torrentDetail.content.downloadStatus.label')"
        hide-details
        density="compact"
        class="vt-file-tree-status-filter"
        data-testid="download-status-filter" />

      <slot name="toolbar-append" />
    </div>

    <TreeView
      v-model:expanded="openedItems"
      class="vt-file-tree-body"
      v-bind="fileTreeNodeAccessors"
      :roots="roots"
      :item-height="itemHeight"
      :selection="internalSelection"
      :keyboard="keyboardMode"
      @select="tree.select"
      @activate="tree.toggleSelection"
      @keyboard-activate="tree.toggleSelection(...tree.selectedNodes.value)"
      @navigate="tree.selectOnly"
      @right-click="onRightClick">
      <template #row="{ node, expanded, toggle }">
        <FileTreeNode :node="node" :expanded="expanded" :toggle="toggle" />
      </template>
    </TreeView>
  </div>
</template>

<style scoped>
.vt-file-tree {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.vt-file-tree-status-filter {
  max-width: 220px;
}

.vt-file-tree-toolbar {
  flex: none;
}

.vt-file-tree-body {
  flex: 1 1 0;
  min-height: 0;
}
</style>
