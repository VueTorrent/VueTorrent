<script setup lang="ts">
import { BlobReader, BlobWriter, ZipWriter } from '@zip.js/zip.js'
import { computed, defineAsyncComponent } from 'vue'
import { useRouter } from 'vue-router'
import RightClickMenu from '@/components/Core/RightClickMenu'
import { useClipboard, useI18nUtils } from '@/composables'
import { downloadBlobData, sortPinnedFirst } from '@/helpers'
import { useAppStore, useCategoryStore, useDashboardStore, useDialogStore, useMaindataStore, usePreferenceStore, useTagStore, useTorrentStore, useVueTorrentStore } from '@/stores'
import { RightClickMenuEntryType, RightClickProperties, Torrent } from '@/types/vuetorrent'

type SelectionState = 'all' | 'some' | 'none'

const checkboxIcons: Record<SelectionState, string> = {
  all: 'mdi-checkbox-marked',
  some: 'mdi-minus-box-outline',
  none: 'mdi-checkbox-blank-outline',
}

const categoryIcons: Record<SelectionState, string> = {
  all: 'mdi-radiobox-marked',
  some: 'mdi-radiobox-indeterminate-variant',
  none: 'mdi-radiobox-blank',
}

const rightClickProperties = defineModel<RightClickProperties>({ required: true })

const { t } = useI18nUtils()
const { copyOrOpenDialog } = useClipboard()
const router = useRouter()
const appStore = useAppStore()
const categoryStore = useCategoryStore()
const dashboardStore = useDashboardStore()
const dialogStore = useDialogStore()
const maindataStore = useMaindataStore()
const preferenceStore = usePreferenceStore()
const tagStore = useTagStore()
const torrentStore = useTorrentStore()
const vueTorrentStore = useVueTorrentStore()

const isAllTorrentsSelected = computed(() => torrentStore.torrents.length <= dashboardStore.selectedTorrents.length)
const isMultiple = computed(() => dashboardStore.selectedTorrents.length > 1)

const hashes = computed(() => dashboardStore.selectedTorrents)
const hash = computed(() => hashes.value[0])
const targetHash = computed(() => rightClickProperties.value.target)

const torrent = computed(() => torrentStore.getTorrentByHash(hash.value))
const torrents = computed(() => dashboardStore.selectedTorrents.map(torrentStore.getTorrentByHash).filter(torrent => !!torrent))

async function resumeTorrents() {
  await torrentStore.resumeTorrents(hashes)
}

async function forceStartTorrents() {
  await torrentStore.forceStartTorrents(hashes)
}

async function pauseTorrents() {
  await torrentStore.pauseTorrents(hashes)
}

function deleteTorrents() {
  dialogStore.createDialog(
    defineAsyncComponent(() => import('@/components/Dialogs/Confirm/ConfirmDeleteDialog.vue')),
    { hashes: [...dashboardStore.selectedTorrents] }
  )
}

function setDownloadPath() {
  dialogStore.createDialog(
    defineAsyncComponent(() => import('@/components/Dialogs/MoveTorrentDialog.vue')),
    { hashes: [...dashboardStore.selectedTorrents], mode: 'dl' }
  )
}

function setSavePath() {
  dialogStore.createDialog(
    defineAsyncComponent(() => import('@/components/Dialogs/MoveTorrentDialog.vue')),
    { hashes: [...dashboardStore.selectedTorrents], mode: 'save' }
  )
}

function renameTorrents() {
  dialogStore.createDialog(
    defineAsyncComponent(() => import('@/components/Dialogs/RenameTorrentDialog.vue')),
    { hash: dashboardStore.selectedTorrents[0] }
  )
}

async function forceRecheck() {
  await torrentStore.recheckTorrents(hashes)
}

async function forceReannounce() {
  await torrentStore.reannounceTorrents(hashes)
}

function selectionState(predicate: (torrent: Torrent) => boolean): SelectionState {
  const matches = torrents.value.filter(predicate).length
  if (matches === 0) return 'none'
  return matches === torrents.value.length ? 'all' : 'some'
}

/** For server endpoints that flip each torrent: skips those already in the target state. */
function getHashesToFlip(predicate: (torrent: Torrent) => boolean) {
  const isEnabledOnAll = selectionState(predicate) === 'all'
  return torrents.value.filter(torrent => predicate(torrent) === isEnabledOnAll).map(torrent => torrent.hash)
}

async function toggleSuperSeeding() {
  await torrentStore.setSuperSeeding(hashes, selectionState(t => t.super_seeding) !== 'all')
}

async function toggleSeqDl() {
  await torrentStore.toggleSeqDl(getHashesToFlip(t => t.seq_dl))
}

async function toggleFLPiecePrio() {
  await torrentStore.toggleFLPiecePrio(getHashesToFlip(t => t.f_l_piece_prio))
}

async function toggleAutoTMM() {
  await torrentStore.toggleAutoTmm(hashes, selectionState(t => t.auto_tmm) !== 'all')
}

function tagState(tag: string) {
  return selectionState(t => t.tags.includes(tag))
}

function openNewTagFormDialog() {
  const selectedHashes = hashes.value
  dialogStore.createDialog(
    defineAsyncComponent(() => import('@/components/Dialogs/TagFormDialog.vue')),
    { onSubmit: tags => torrentStore.addTorrentTags(selectedHashes, tags) },
    () => void maindataStore.syncMaindata()
  )
}

async function clearAllTags() {
  await torrentStore.removeTorrentAllTags(hashes.value)
}

function openNewCategoryFormDialog() {
  const selectedHashes = hashes.value
  dialogStore.createDialog(
    defineAsyncComponent(() => import('@/components/Dialogs/CategoryFormDialog.vue')),
    {
      onSubmit: cat => {
        void torrentStore.setTorrentCategory(selectedHashes, cat.name).then(maindataStore.syncMaindata)
      },
    }
  )
}

async function clearCategory() {
  await torrentStore.setTorrentCategory(hashes.value, '').then(maindataStore.syncMaindata)
}

async function toggleTag(tag: string) {
  if (tagState(tag) === 'all') await torrentStore.removeTorrentTags(hashes.value, [tag])
  else await torrentStore.addTorrentTags(hashes.value, [tag])
  maindataStore.syncMaindata()
}

function setDownloadLimit() {
  dialogStore.createDialog(
    defineAsyncComponent(() => import('@/components/Dialogs/SpeedLimitDialog.vue')),
    { hashes: hashes.value, mode: 'download' }
  )
}

function setUploadLimit() {
  dialogStore.createDialog(
    defineAsyncComponent(() => import('@/components/Dialogs/SpeedLimitDialog.vue')),
    { hashes: hashes.value, mode: 'upload' }
  )
}

function setShareLimit() {
  dialogStore.createDialog(
    defineAsyncComponent(() => import('@/components/Dialogs/ShareLimitDialog.vue')),
    { hashes: hashes.value }
  )
}

function bulkUpdatetrackers() {
  dialogStore.createDialog(
    defineAsyncComponent(() => import('@/components/Dialogs/BulkUpdateTrackers/BulkUpdateTrackersDialog.vue')),
    { hashes: hashes.value }
  )
}

async function exportTorrents() {
  const ts = [...torrents.value]
  if (ts.length === 1) {
    const t = ts[0]
    const blob = await torrentStore.exportTorrent(t.hash)
    downloadBlobData(`${t.name}.torrent`, blob)
    return
  }

  const zipWriter = new ZipWriter(new BlobWriter('application/zip'), { bufferedWrite: true })
  await Promise.all(ts.map(t => torrentStore.exportTorrent(t.hash).then(blob => zipWriter.add(`${t.name}-${t.truncated_hash}.torrent`, new BlobReader(blob)))))
  downloadBlobData('torrents.zip', await zipWriter.close())
}

function getTagEntry(tag: string): RightClickMenuEntryType {
  return {
    text: tag,
    icon: checkboxIcons[tagState(tag)],
    coloredItem: { kind: 'tag', name: tag },
    pin: { pinned: vueTorrentStore.isTagFavourite(tag), toggle: () => vueTorrentStore.toggleTagFavourite(tag) },
    action: () => void toggleTag(tag),
  }
}

function getCategoryEntry(name: string): RightClickMenuEntryType {
  return {
    text: name,
    icon: categoryIcons[selectionState(t => t.category === name)],
    coloredItem: { kind: 'category', name },
    pin: { pinned: vueTorrentStore.isCategoryFavourite(name), toggle: () => vueTorrentStore.toggleCategoryFavourite(name) },
    action: () => void torrentStore.setTorrentCategory(hashes.value, name).then(maindataStore.syncMaindata),
  }
}

const menuData = computed<RightClickMenuEntryType[]>(() => [
  {
    text: t('dashboard.right_click.advanced.title'),
    icon: 'mdi-head-cog',
    children: [
      {
        text: t('dashboard.right_click.advanced.download_path'),
        icon: 'mdi-tray-arrow-down',
        action: setDownloadPath,
      },
      {
        text: t('dashboard.right_click.advanced.save_path'),
        icon: 'mdi-content-save',
        action: setSavePath,
      },
      {
        text: t('dashboard.right_click.advanced.edit_trackers'),
        icon: 'mdi-link-edit',
        action: bulkUpdatetrackers,
      },
      {
        text: t('dashboard.right_click.advanced.rename'),
        icon: 'mdi-rename-box',
        hidden: isMultiple.value,
        action: renameTorrents,
      },
      {
        text: t('dashboard.right_click.advanced.recheck'),
        icon: 'mdi-playlist-check',
        action: () => void forceRecheck(),
      },
      {
        text: t('dashboard.right_click.advanced.reannounce'),
        icon: 'mdi-bullhorn',
        action: () => void forceReannounce(),
      },
      {
        text: t('dashboard.right_click.advanced.super_seeding'),
        icon: checkboxIcons[selectionState(t => t.super_seeding)],
        action: () => void toggleSuperSeeding(),
      },
      {
        text: t('dashboard.right_click.advanced.seq_dl'),
        icon: checkboxIcons[selectionState(t => t.seq_dl)],
        action: () => void toggleSeqDl(),
      },
      {
        text: t('dashboard.right_click.advanced.f_l_prio'),
        icon: checkboxIcons[selectionState(t => t.f_l_piece_prio)],
        action: () => void toggleFLPiecePrio(),
      },
      {
        text: t('dashboard.right_click.advanced.auto_tmm'),
        icon: checkboxIcons[selectionState(t => t.auto_tmm)],
        action: () => void toggleAutoTMM(),
      },
    ],
  },
  {
    text: t('dashboard.right_click.priority.title'),
    icon: 'mdi-priority-high',
    hidden: !(preferenceStore.preferences?.queueing_enabled || false),
    children: [
      {
        text: t('dashboard.right_click.priority.top'),
        icon: 'mdi-priority-high',
        action: () => void torrentStore.setTorrentPriority(hashes.value, 'topPrio'),
      },
      {
        text: t('dashboard.right_click.priority.increase'),
        icon: 'mdi-arrow-up',
        action: () => void torrentStore.setTorrentPriority(hashes.value, 'increasePrio'),
      },
      {
        text: t('dashboard.right_click.priority.decrease'),
        icon: 'mdi-arrow-down',
        action: () => void torrentStore.setTorrentPriority(hashes.value, 'decreasePrio'),
      },
      {
        text: t('dashboard.right_click.priority.bottom'),
        icon: 'mdi-priority-low',
        action: () => void torrentStore.setTorrentPriority(hashes.value, 'bottomPrio'),
      },
    ],
  },
  {
    text: t('dashboard.right_click.tags.title'),
    icon: 'mdi-tag',
    disabled: tagStore.tags.length === 0,
    disabledText: t('dashboard.right_click.tags.disabled_title'),
    disabledIcon: 'mdi-tag-off',
    children: sortPinnedFirst(tagStore.tags, vueTorrentStore.isTagFavourite).map(getTagEntry),
    slots: {
      top: [
        {
          text: t('settings.tagsAndCategories.createNewTag'),
          icon: 'mdi-plus',
          action: openNewTagFormDialog,
        },
        {
          text: t('dashboard.right_click.tags.clear_all'),
          icon: 'mdi-playlist-remove',
          hidden: selectionState(t => t.tags.length > 0) === 'none',
          action: () => void clearAllTags().then(maindataStore.syncMaindata),
        },
      ],
    },
  },
  {
    text: t('dashboard.right_click.category.title'),
    icon: 'mdi-label',
    disabled: categoryStore.categories.length === 0,
    disabledText: t('dashboard.right_click.category.disabled_title'),
    disabledIcon: 'mdi-label-off',
    pinnedChildren: categoryStore.categoryNodes.filter(category => vueTorrentStore.isCategoryFavourite(category.name)).map(category => getCategoryEntry(category.name)),
    children: categoryStore.categoryNodes.map(category => getCategoryEntry(category.name)),
    slots: {
      top: [
        {
          text: t('settings.tagsAndCategories.createNewCategory'),
          icon: 'mdi-plus',
          action: openNewCategoryFormDialog,
        },
        {
          text: t('dashboard.right_click.category.clear'),
          icon: 'mdi-backspace-reverse',
          hidden: selectionState(t => t.category.length > 0) === 'none',
          action: () => void clearCategory().then(maindataStore.syncMaindata),
        },
      ],
    },
  },
  {
    text: t('dashboard.right_click.speed_limit.title'),
    icon: 'mdi-speedometer-slow',
    children: [
      {
        text: t('dashboard.right_click.speed_limit.download'),
        icon: 'mdi-download',
        action: setDownloadLimit,
      },
      {
        text: t('dashboard.right_click.speed_limit.upload'),
        icon: 'mdi-upload',
        action: setUploadLimit,
      },
      {
        text: t('dashboard.right_click.speed_limit.share'),
        icon: 'mdi-account-group',
        action: setShareLimit,
      },
    ],
  },
  {
    text: t('dashboard.right_click.copy.title'),
    icon: 'mdi-content-copy',
    children: [
      {
        text: t('dashboard.right_click.copy.name'),
        icon: 'mdi-alphabetical-variant',
        action: () => void copyOrOpenDialog(torrents.value.map(t => t.name).join('\n')),
      },
      {
        text: t('dashboard.right_click.copy.hash'),
        icon: 'mdi-pound',
        action: () => void copyOrOpenDialog(torrents.value.map(t => t.hash).join('\n')),
      },
      {
        text: t('dashboard.right_click.copy.magnet'),
        icon: 'mdi-magnet',
        action: () => void copyOrOpenDialog(torrents.value.map(t => t.magnet).join('\n')),
      },
      {
        text: t('dashboard.right_click.copy.comment'),
        icon: 'mdi-comment-text',
        hidden: !appStore.isFeatureAvailable('5.0.0'),
        disabled: !torrent.value?.comment,
        action: () => void copyOrOpenDialog(torrents.value.map(t => t.comment).join('\n\n')),
      },
    ],
  },
  {
    text: t('dashboard.right_click.selection.title'),
    icon: 'mdi-select',
    children: [
      {
        text: t('common.selectNone'),
        icon: 'mdi-select',
        hidden: !dashboardStore.isSelectionMultiple,
        action: () => dashboardStore.unselectAllTorrents(),
      },
      {
        text: t('common.selectAll'),
        icon: 'mdi-select-all',
        hidden: isAllTorrentsSelected.value,
        action: () => dashboardStore.selectAllTorrents(),
      },
      {
        text: t('dashboard.right_click.selection.span_selection'),
        icon: 'mdi-arrow-expand-vertical',
        hidden: !dashboardStore.isSelectionMultiple,
        action: () => dashboardStore.spanTorrentSelection(targetHash.value),
      },
      {
        text: t('dashboard.right_click.selection.disable_select_mode'),
        icon: 'mdi-checkbox-blank-outline',
        hidden: !dashboardStore.isSelectionMultiple,
        action: () => (dashboardStore.isSelectionMultiple = false),
      },
      {
        text: t('dashboard.right_click.selection.enable_select_mode'),
        icon: 'mdi-checkbox-marked',
        hidden: dashboardStore.isSelectionMultiple,
        action: () => (dashboardStore.isSelectionMultiple = true),
      },
    ],
  },
  {
    text: t('dashboard.right_click.export', dashboardStore.selectedTorrents.length),
    icon: isMultiple.value ? 'mdi-download-multiple' : 'mdi-download',
    hidden: !appStore.isFeatureAvailable('4.5.0'),
    action: () => void exportTorrents(),
  },
  {
    text: t('dashboard.right_click.info'),
    icon: 'mdi-information',
    hidden: isMultiple.value,
    action: (): void => void router.push({ name: 'torrentDetail', params: { hash: hash.value } }),
  },
])
</script>

<template>
  <div :style="`position: absolute; left: ${rightClickProperties.offset[0]}px; top: ${rightClickProperties.offset[1]}px;`">
    <RightClickMenu v-model="rightClickProperties.isVisible" :menu-data="menuData">
      <template #top>
        <v-list-item>
          <div class="d-flex justify-space-around">
            <v-tooltip location="top">
              <template #activator="{ props }">
                <v-btn density="compact" variant="plain" icon="mdi-play" v-bind="props" @click="resumeTorrents" />
              </template>
              <span>{{ t('dashboard.right_click.top.resume') }}</span>
            </v-tooltip>

            <v-tooltip location="top">
              <template #activator="{ props }">
                <v-btn density="compact" variant="plain" icon="mdi-fast-forward" v-bind="props" @click="forceStartTorrents" />
              </template>
              <span>{{ t('dashboard.right_click.top.force_resume') }}</span>
            </v-tooltip>

            <v-tooltip location="top">
              <template #activator="{ props }">
                <v-btn density="compact" variant="plain" icon="mdi-pause" v-bind="props" @click="pauseTorrents" />
              </template>
              <span>{{ t('dashboard.right_click.top.pause') }}</span>
            </v-tooltip>

            <v-tooltip location="top">
              <template #activator="{ props }">
                <v-btn color="red" density="compact" variant="plain" icon="mdi-delete-forever" v-bind="props" @click="deleteTorrents" />
              </template>
              <span>{{ t('dashboard.right_click.top.delete') }}</span>
            </v-tooltip>
          </div>
        </v-list-item>
      </template>
    </RightClickMenu>
  </div>
</template>
