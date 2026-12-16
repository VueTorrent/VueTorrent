<script setup lang="ts">
import { storeToRefs } from 'pinia'
import type { Ref } from 'vue'
import { usePreferenceStore } from '@/stores'
import { EnhancedAppPreferences } from '@/types/qbit/models/AppPreferences'

const pref = storeToRefs(usePreferenceStore()).draft as Ref<EnhancedAppPreferences>
</script>

<template>
  <v-list>
    <v-list-item>
      <v-checkbox v-model="pref.auto_ban_bt_player_peer" hide-details :label="$t('settings.addons.enhanced_edition.auto_ban_bt_player_peer')" />
    </v-list-item>

    <v-list-item>
      <v-checkbox v-model="pref.auto_ban_unknown_peer" hide-details :label="$t('settings.addons.enhanced_edition.auto_ban_unknown_peer')" />
    </v-list-item>

    <v-list-item>
      <v-checkbox v-model="pref.auto_update_trackers_enabled" hide-details :label="$t('settings.addons.enhanced_edition.auto_update_trackers')" />
    </v-list-item>

    <v-list-item>
      <v-text-field
        v-model="pref.customize_trackers_list_url"
        :disabled="!pref.auto_update_trackers_enabled"
        hide-details
        :label="$t('settings.addons.enhanced_edition.trackers_list_url')" />
    </v-list-item>

    <v-list-item>
      <v-textarea
        v-model="pref.public_trackers"
        disabled
        auto-grow
        persistent-hint
        :hint="$t('settings.bittorrent.autoAddTrackersHint')"
        :label="$t('settings.addons.enhanced_edition.public_trackers')" />
    </v-list-item>
  </v-list>
</template>

<style scoped></style>
