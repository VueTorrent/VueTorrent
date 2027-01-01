<script setup lang="ts">
import { computed, shallowRef } from 'vue'
import { useChipColor, useI18nUtils } from '@/composables'
import type { ChipColorKind } from '@/stores/chipColors'

const props = defineProps<{
  kind: ChipColorKind
  name: string | null
}>()

/** `null` when there is no custom color. */
const color = defineModel<string | null>({ required: true })

const { t } = useI18nUtils()
const { getDefaultColor } = useChipColor()

const isOpened = shallowRef(false)
/** The color picked in the dialog, applied when it is saved. */
const draft = shallowRef<string | null>(null)

const icon = computed(() => (props.kind === 'tag' ? 'mdi-tag' : 'mdi-label'))
const defaultColor = computed(() => getDefaultColor(props.kind, props.name))

function open() {
  draft.value = color.value
  isOpened.value = true
}

function save() {
  color.value = draft.value
  isOpened.value = false
}
</script>

<template>
  <v-list-item class="mb-4" :title="t('dialogs.chipColor.label')" :subtitle="color?.toUpperCase() ?? t('dialogs.chipColor.default')" aria-haspopup="dialog" @click="open">
    <template #prepend>
      <v-icon :icon="icon" class="opacity-100 mr-3" :color="color ?? defaultColor" />
    </template>
    <template #append>
      <v-icon icon="mdi-chevron-right" />
    </template>
  </v-list-item>

  <v-dialog v-model="isOpened" max-width="340">
    <v-card>
      <v-card-title>{{ t('dialogs.chipColor.label') }}</v-card-title>
      <v-card-text class="d-flex justify-center pa-2">
        <v-color-picker :model-value="draft ?? defaultColor" elevation="0" mode="hex" :modes="['hex']" @update:model-value="draft = $event" />
      </v-card-text>
      <v-card-actions>
        <v-btn :disabled="draft === null" @click="draft = null">{{ t('dialogs.chipColor.reset') }}</v-btn>
        <v-spacer />
        <v-btn color="error" @click="isOpened = false">{{ t('common.cancel') }}</v-btn>
        <v-btn color="accent" @click="save">{{ t('common.save') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
