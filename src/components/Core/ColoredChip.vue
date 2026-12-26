<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import { useTheme } from 'vuetify'
import { useChipColor, useI18nUtils } from '@/composables'
import { useChipColorStore, useVueTorrentStore } from '@/stores'
import type { ChipColorKind } from '@/stores/chipColors'

const props = withDefaults(
  defineProps<{
    defaultColor: string
    disabled?: boolean
    disabledValue?: string
    /** What the value names, for the kinds that can have a custom color. */
    colorKind?: ChipColorKind
    value: string
  }>(),
  {
    disabled: false,
  }
)

const { t } = useI18nUtils()
const { current } = useTheme()
const { getGeneratedColor } = useChipColor()
const chipColorStore = useChipColorStore()
const { enableHashColors, hideColoredChip } = storeToRefs(useVueTorrentStore())

function getThemeColor(color: string) {
  return current.value.colors[color] ?? color
}

const chipColor = computed(() => {
  if (props.disabled) return props.defaultColor

  const customColor = props.colorKind && chipColorStore.getColor(props.colorKind, props.value)
  if (customColor) return customColor

  return enableHashColors.value ? getGeneratedColor(props.value) : props.defaultColor
})
const rawChipColor = computed(() => getThemeColor(chipColor.value))
const chipValue = computed(() => (props.disabled ? props.disabledValue || props.value || t('common.none') : props.value))
const shouldShowColoredChips = computed(() => !hideColoredChip.value)
</script>

<template>
  <v-chip v-if="shouldShowColoredChips" :color="chipColor" variant="flat">
    {{ chipValue }}
    <template v-if="$slots.append" #append>
      <slot name="append" />
    </template>
  </v-chip>
  <div v-else class="text-no-wrap" :style="`color: ${rawChipColor}`">
    {{ chipValue }}
    <slot name="append" />
  </div>
</template>
