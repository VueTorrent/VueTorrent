<script setup lang="ts">
import { ref } from 'vue'
import ConfirmDialog from './ConfirmDialog.vue'
import { useFilterPresetStore } from '@/stores'
import { FilterPreset } from '@/types/vuetorrent'

const props = defineProps<{
  guid: string
  preset: FilterPreset
}>()

const filterPresetStore = useFilterPresetStore()

const includeSort = ref(!!props.preset.sortCriterias || !filterPresetStore.hasAnyFilter)
</script>

<template>
  <ConfirmDialog :guid="guid" :title="$t('dialogs.confirm.updateFilterPreset')" yes-color="error" @confirm="filterPresetStore.updateFilterPreset(preset.id, includeSort)">
    <div class="text-pre">{{ preset.name }}</div>
    <v-checkbox v-model="includeSort" :disabled="!filterPresetStore.hasAnyFilter" density="compact" hide-details :label="$t('dialogs.saveFilterPreset.includeSort')" />
  </ConfirmDialog>
</template>
