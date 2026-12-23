<script setup lang="ts" generic="T">
import { ref } from 'vue'
import { useDisplay } from 'vuetify'
import { useI18nUtils } from '@/composables'

defineProps<{
  label: string
  color: string
  active: boolean
  items: { value: T; title: string; icon: string }[]
}>()

defineEmits<{
  toggle: []
  reset: []
  remove: [value: T]
}>()

const { t } = useI18nUtils()
const { mobile } = useDisplay()
const open = ref(false)
</script>

<template>
  <div class="d-flex align-center">
    <v-chip :color="color" variant="elevated" closable @click.stop="$emit('toggle')" @click:close.stop="$emit('reset')">
      <template #prepend>
        <v-icon class="mr-1">{{ active ? 'mdi-filter' : 'mdi-filter-off' }}</v-icon>
      </template>
      {{ label }}
    </v-chip>

    <v-btn icon="mdi-chevron-right" size="small" variant="text" :aria-label="label" :aria-expanded="open" aria-haspopup="menu" />

    <v-menu
      v-model="open"
      activator="parent"
      submenu
      :open-on-hover="!mobile"
      open-on-click
      :close-on-content-click="false"
      close-delay="100"
      open-delay="0"
      location="right"
      max-height="60vh">
      <v-list density="compact" role="menu">
        <v-list-item
          v-for="(item, index) in items"
          :key="index"
          :title="item.title"
          :prepend-icon="item.icon"
          append-icon="mdi-close"
          :aria-label="`${t('common.disable')}: ${item.title}`"
          role="menuitem"
          @click="$emit('remove', item.value)" />
      </v-list>
    </v-menu>
  </div>
</template>
