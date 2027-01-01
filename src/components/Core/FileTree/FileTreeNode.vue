<script setup lang="ts">
import { computed, inject, toValue } from 'vue'
import { fileTreeKey } from './context'
import RawNumberTooltip from '@/components/Core/RawNumberTooltip.vue'
import { useI18nUtils, useNumberFormatter } from '@/composables'
import { FilePriority } from '@/constants/qbit'
import { formatPercent, getFileIcon } from '@/helpers'
import { TreeNode } from '@/types/vuetorrent'

const props = defineProps<{
  node: TreeNode
  expanded: boolean
  toggle: () => void
}>()

const folderColor = '#ffe476'

const { t } = useI18nUtils()
const { formatData } = useNumberFormatter()

const context = inject(fileTreeKey)
if (!context) throw new Error('FileTreeNode must be used inside a FileTree')
const { tree } = context

const showProgress = computed(() => toValue(context.showProgress))

function getNodeColor(node: TreeNode) {
  if (!node.wanted) {
    return 'grey'
  }

  return showProgress.value && node.progress === 1 ? 'green' : ''
}

/** qBittorrent reports -1 when it has no piece availability, e.g. for a seeding torrent */
function formatAvailability(availability: number) {
  return availability < 0 ? t('common.NA') : formatPercent(availability)
}

function getNodeDeepCount(node: TreeNode) {
  const [folderCount, fileCount] = node.deepCount

  const res = []
  if (folderCount > 1) {
    res.push(t('torrentDetail.content.folderInfo', folderCount - 1))
  }
  if (fileCount > 0) {
    res.push(t('torrentDetail.content.fileInfo', fileCount))
  }

  return res.join(', ')
}
</script>

<template>
  <div class="d-flex flex-column py-2 pr-3" :title="showProgress ? `${formatPercent(props.node.progress)} / ${formatAvailability(props.node.availability)}` : undefined">
    <div class="d-flex">
      <!-- Selection checkbox -->
      <div class="d-flex align-center cursor-pointer" @click.stop="tree.toggleSelection(node)">
        <v-icon v-if="node.allWanted" :color="getNodeColor(node)" icon="mdi-checkbox-marked" />
        <v-icon v-else-if="node.wanted" :color="getNodeColor(node)" icon="mdi-checkbox-intermediate-variant" />
        <v-icon v-else :color="getNodeColor(node)" icon="mdi-checkbox-blank-outline" />
      </div>

      <!-- Node icon -->
      <div v-if="node.type === 'folder'" class="d-flex align-center spacer cursor-pointer" @click.stop="toggle()">
        <v-icon v-if="node.fullName === ''" icon="mdi-file-tree" />
        <v-icon v-else-if="expanded" icon="mdi-folder-open" :color="folderColor" />
        <v-icon v-else icon="mdi-folder" :color="folderColor" />
      </div>
      <div v-else class="d-flex align-center spacer">
        <v-icon :icon="getFileIcon(node.name)" />
      </div>

      <!-- Node content -->
      <div class="d-flex flex-column overflow-hidden text-no-wrap mr-3">
        <div :class="`text-${getNodeColor(node)}`">
          {{ node.name }}
        </div>
        <div class="text-grey">
          <RawNumberTooltip :value="node.size" :unit="t('units.byte', node.size)">
            {{ formatData({ data: node.size }) }}
          </RawNumberTooltip>
          <template v-if="node.type === 'folder' && node.selectedSize > 0">
            (
            <RawNumberTooltip :value="node.selectedSize" :unit="t('units.byte', node.selectedSize)">
              {{ formatData({ data: node.selectedSize }) }}
            </RawNumberTooltip>
            )
          </template>
          <template v-if="node.type === 'folder'">
            {{ ` | ${getNodeDeepCount(node)}` }}
          </template>
        </div>
      </div>

      <v-spacer />

      <!-- Priority icon -->
      <div class="d-flex align-center">
        <v-icon v-if="node.priority === FilePriority.MAXIMAL" color="error"> mdi-arrow-up </v-icon>
        <v-icon v-else-if="node.priority === FilePriority.HIGH" color="warning"> mdi-arrow-top-right </v-icon>
        <v-icon v-else-if="node.priority === FilePriority.NORMAL"> mdi-minus </v-icon>
        <v-icon v-else-if="node.priority === FilePriority.MIXED"> mdi-tilde </v-icon>
        <v-icon v-else-if="node.priority === FilePriority.DO_NOT_DOWNLOAD" color="grey"> mdi-cancel </v-icon>
      </div>
    </div>

    <v-progress-linear
      v-if="showProgress"
      :model-value="node.progress"
      max="1"
      :color="getNodeColor(node)"
      rounded="sm"
      :buffer-value="node.availability"
      buffer-color="accent"
      buffer-opacity=".5" />
  </div>
</template>

<style scoped lang="scss">
.spacer {
  margin-left: 8px;
  margin-right: 16px;
}
</style>
