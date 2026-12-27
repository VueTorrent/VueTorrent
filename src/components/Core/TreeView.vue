<script setup lang="ts" generic="T">
import { vOnLongPress } from '@vueuse/components'
import { useElementSize } from '@vueuse/core'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useDisplay } from 'vuetify'
import { VVirtualScroll } from 'vuetify/components/VVirtualScroll'
import { useTreeViewKeyboardNavigation } from '@/composables'
import { flattenTree } from '@/helpers'
import type { TreeRow } from '@/types/vuetorrent'

const props = withDefaults(
  defineProps<{
    roots: T[]
    getKey: (node: T) => string
    /** Children in display order. */
    getChildren: (node: T) => T[]
    /** Height of a row in pixels. */
    itemHeight: number
    /** Be as tall as the visible rows instead of filling the parent. */
    fitContent?: boolean
    /** Keys of the selected nodes. */
    selection?: ReadonlySet<string>
    /** `global` listens on the whole document, `local` only while the tree has the focus. */
    keyboard?: 'global' | 'local' | 'off'
    /** Draw a thin line under every row. */
    divided?: boolean
    /** Keys of the expanded nodes. */
    expanded?: Set<string>
  }>(),
  { keyboard: 'local', divided: false, fitContent: false }
)

const emit = defineEmits<{
  select: [e: MouseEvent, node: T]
  activate: [node: T]
  keyboardActivate: []
  rightClick: [e: MouseEvent, node: T]
  navigate: [key: string]
  'update:expanded': [value: Set<string>]
}>()

defineSlots<{
  row(props: { node: T; depth: number; expanded: boolean; expandable: boolean; selected: boolean; cursor: boolean; toggle: () => void }): unknown
}>()

const { mobile } = useDisplay()

const root = ref<HTMLElement>()
const scrollArea = ref<HTMLElement>()
const scrollView = ref<VVirtualScroll>()
const { height: measuredHeight } = useElementSize(scrollArea)

// A local mirror keeps the state synchronous even when the parent binds it with v-model.
const localExpanded = shallowRef(props.expanded ?? new Set<string>())
watch(
  () => props.expanded,
  value => {
    if (value) localExpanded.value = value
  }
)
const expandedKeys = computed({
  get: () => localExpanded.value,
  set: value => {
    localExpanded.value = value
    emit('update:expanded', value)
  },
})

/** Key of the row the keyboard navigation starts from. Starts at the last selected row, as the selection outlives this component. */
const cursorKey = shallowRef([...(props.selection ?? [])].at(-1) ?? '')
watch(
  () => props.selection,
  selection => {
    if (!selection?.size) cursorKey.value = ''
  }
)

const rows = computed(() =>
  flattenTree(props.roots, {
    getKey: props.getKey,
    getChildren: props.getChildren,
    isExpanded: key => expandedKeys.value.has(key),
  })
)

const SCROLL_PADDING = 16
const fittedHeight = computed(() => (props.fitContent ? rows.value.length * props.itemHeight + SCROLL_PADDING : undefined))
const indent = computed(() => (mobile.value ? 12 : 24))

function onSelect(e: MouseEvent, row: TreeRow<T>) {
  cursorKey.value = row.key
  emit('select', e, row.node)
}

function onRightClick(e: MouseEvent, row: TreeRow<T>) {
  cursorKey.value = row.key
  emit('rightClick', e, row.node)
}

let pressedKey: string | undefined

function onPointerDown(row: TreeRow<T>) {
  pressedKey = row.key
}

function onLongPress(e: PointerEvent) {
  const key = pressedKey
  pressedKey = undefined
  if (key === undefined) return
  const row = rows.value.find(r => r.key === key)
  if (row) onRightClick(e, row)
}

function toggle(row: TreeRow<T>) {
  const next = new Set(expandedKeys.value)
  if (!next.delete(row.key)) next.add(row.key)
  expandedKeys.value = next
}

function onToggleClick(e: MouseEvent, row: TreeRow<T>) {
  if (!row.expandable) return
  e.stopPropagation()
  toggle(row)
}

const { handle } = useTreeViewKeyboardNavigation(rows, cursorKey, {
  expand: row => {
    expandedKeys.value = new Set(expandedKeys.value).add(row.key)
  },
  collapse: row => {
    const target = row.expanded ? row.key : row.parentKey
    if (target === undefined) return

    const next = new Set(expandedKeys.value)
    if (next.delete(target)) expandedKeys.value = next
    if (target !== row.key) cursorKey.value = target
  },
  activate: () => emit('keyboardActivate'),
  onNavigate: key => emit('navigate', key),
})

function scrollToIndex(index: number) {
  scrollView.value?.scrollToIndex(Math.max(0, index))
}

function onKeydown(e: KeyboardEvent) {
  if (props.keyboard === 'off') return

  const result = handle(e)
  if (result.handled && result.moved) {
    scrollToIndex(result.cursor - Math.floor(measuredHeight.value / props.itemHeight / 2))
  }
}

function onDocumentKeydown(e: KeyboardEvent) {
  if (props.keyboard === 'global') onKeydown(e)
}

function scrollToKey(key: string) {
  scrollToIndex(rows.value.findIndex(row => row.key === key))
}

onMounted(() => document.addEventListener('keydown', onDocumentKeydown))
onBeforeUnmount(() => document.removeEventListener('keydown', onDocumentKeydown))

defineExpose({ root, rows, scrollToKey })
</script>

<template>
  <div
    ref="root"
    class="vt-tree-view"
    tabindex="-1"
    :style="fittedHeight === undefined ? undefined : { height: `${fittedHeight}px` }"
    @keydown="keyboard === 'local' && onKeydown($event)">
    <div ref="scrollArea" class="vt-tree-view-body">
      <v-virtual-scroll ref="scrollView" :items="rows" item-key="key" :height="measuredHeight" :item-height="itemHeight" class="pa-2">
        <template #default="{ item: row, index }">
          <div
            v-on-long-press="onLongPress"
            data-custom-context-menu
            :class="['vt-tree-row d-flex align-center', { divided: divided && index < rows.length - 1, selected: selection?.has(row.key) }]"
            :style="{ paddingLeft: `${row.depth * indent}px` }"
            @pointerdown="onPointerDown(row)"
            @click.stop="onSelect($event, row)"
            @contextmenu="onRightClick($event, row)"
            @dblclick.stop="emit('activate', row.node)">
            <div :class="['vt-tree-toggle d-flex align-center justify-center', { 'cursor-pointer': row.expandable }]" @click="onToggleClick($event, row)">
              <v-icon v-if="row.expandable" :icon="row.expanded ? 'mdi-chevron-up' : 'mdi-chevron-down'" />
            </div>

            <div class="vt-tree-row-content">
              <slot
                name="row"
                :node="row.node"
                :depth="row.depth"
                :expanded="row.expanded"
                :expandable="row.expandable"
                :selected="!!selection?.has(row.key)"
                :cursor="row.key === cursorKey"
                :toggle="() => toggle(row)" />
            </div>
          </div>
        </template>
      </v-virtual-scroll>
    </div>
  </div>
</template>

<style scoped lang="scss">
.vt-tree-view {
  display: flex;
  flex-direction: column;
  min-height: 0;
  outline: none;
}

.vt-tree-view-body {
  flex: 1 1 0;
  min-height: 0;
}

.vt-tree-toggle {
  flex: none;
  width: 24px;
  align-self: stretch;
}

.vt-tree-row-content {
  flex: 1 1 0;
  min-width: 0;
}

// Drawn inside the row, so the row keeps the fixed height the virtual scroll expects, and only under the part of the row after its indent.
.divided {
  background-image: linear-gradient(rgba(var(--v-theme-on-surface), 0.3), rgba(var(--v-theme-on-surface), 0.3));
  background-repeat: no-repeat;
  background-size: 100% 1px;
  background-position: bottom;
  background-origin: content-box;
}

[class*='v-theme--dark-'] .selected {
  background-color: rgb(var(--v-theme-surface));
  filter: brightness(135%);
}

[class*='v-theme--light-'] .selected {
  background-color: rgb(var(--v-theme-surface));
  filter: brightness(75%);
}
</style>
