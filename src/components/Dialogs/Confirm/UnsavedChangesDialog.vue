<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
import { useDialog, useI18nUtils } from '@/composables'

const props = defineProps<{ guid: string; count: number }>()

const emit = defineEmits(['leave', 'save', 'discard', 'cancel'])

const { t } = useI18nUtils()
const { isOpened } = useDialog(props.guid)

function choose(choice: 'leave' | 'save' | 'discard' | 'cancel') {
  isOpened.value = false
  emit(choice)
}

function handleKeyboardShortcuts(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    choose('cancel')
  }
}

onMounted(() => {
  document.addEventListener('keydown', handleKeyboardShortcuts)
})

onUnmounted(() => {
  document.removeEventListener('keydown', handleKeyboardShortcuts)
})
</script>

<template>
  <v-dialog :model-value="isOpened" persistent max-width="500">
    <v-card>
      <v-card-title class="ios-margin">
        <v-toolbar color="transparent">
          <v-toolbar-title>{{ t('settings.unsavedChanges.title') }}</v-toolbar-title>
          <v-btn icon="mdi-close" @click="choose('cancel')" />
        </v-toolbar>
      </v-card-title>

      <v-card-text>{{ t('settings.unsavedChanges.text', count) }}</v-card-text>

      <v-card-actions class="flex-wrap">
        <v-btn color="error" variant="flat" @click="choose('discard')">
          {{ t('settings.unsavedChanges.discard') }}
        </v-btn>
        <v-spacer />
        <v-btn variant="flat" @click="choose('leave')">
          {{ t('settings.unsavedChanges.leaveUnsaved') }}
        </v-btn>
        <v-btn color="accent" variant="elevated" @click="choose('save')">
          {{ t('settings.unsavedChanges.save') }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
