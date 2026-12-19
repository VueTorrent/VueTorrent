<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { useAppStore, usePreferenceStore } from '@/stores'

defineEmits(['resumeTorrents', 'pauseTorrents', 'deleteTorrents', 'openSearchEngine', 'openRssArticles', 'openTorrentCreator', 'openCookiesManager', 'openLogs', 'openSettings'])

const appStore = useAppStore()
const { isDirty } = storeToRefs(usePreferenceStore())
</script>

<template>
  <v-menu location="bottom">
    <template #activator="{ props }">
      <v-btn icon="mdi-dots-vertical" v-bind="props" />
    </template>
    <v-list>
      <v-list-item :title="$t('topbar.overflow.resume')" @click="$emit('resumeTorrents')">
        <template #prepend>
          <v-icon>mdi-play</v-icon>
        </template>
      </v-list-item>

      <v-list-item :title="$t('topbar.overflow.pause')" @click="$emit('pauseTorrents')">
        <template #prepend>
          <v-icon>mdi-pause</v-icon>
        </template>
      </v-list-item>

      <v-list-item :title="$t('topbar.overflow.delete')" @click="$emit('deleteTorrents')">
        <template #prepend>
          <v-icon>mdi-delete</v-icon>
        </template>
      </v-list-item>

      <v-divider />

      <v-list-item :title="$t('topbar.overflow.searchEngine')" @click="$emit('openSearchEngine')">
        <template #prepend>
          <v-icon>mdi-search-web</v-icon>
        </template>
      </v-list-item>

      <v-list-item :title="$t('topbar.overflow.rssArticles')" @click="$emit('openRssArticles')">
        <template #prepend>
          <v-icon>mdi-rss</v-icon>
        </template>
      </v-list-item>

      <v-list-item v-if="appStore.isFeatureAvailable('5')" :title="$t('topbar.overflow.torrentCreator')" @click="$emit('openTorrentCreator')">
        <template #prepend>
          <v-icon>mdi-file-plus</v-icon>
        </template>
      </v-list-item>

      <v-list-item v-if="appStore.isFeatureAvailable('5.1')" :title="$t('topbar.overflow.cookies')" @click="$emit('openCookiesManager')">
        <template #prepend>
          <v-icon>mdi-cookie</v-icon>
        </template>
      </v-list-item>

      <v-list-item :title="$t('topbar.overflow.logs')" @click="$emit('openLogs')">
        <template #prepend>
          <v-icon>mdi-file-document-multiple</v-icon>
        </template>
      </v-list-item>

      <v-list-item
        :title="$t('topbar.overflow.settings')"
        :aria-label="isDirty ? $t('topbar.overflow.settingsUnsaved') : $t('topbar.overflow.settings')"
        @click="$emit('openSettings')">
        <template #prepend>
          <v-badge dot color="warning" :model-value="isDirty">
            <v-icon>mdi-cog</v-icon>
          </v-badge>
        </template>
      </v-list-item>
    </v-list>
  </v-menu>
</template>

<style scoped>
:deep(.v-badge__badge) {
  pointer-events: none;
}
</style>
