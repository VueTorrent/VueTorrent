<script setup lang="ts">
import { computed } from 'vue'
import { useDialog } from '@/composables'
import { backend } from '@/services/backend'

const props = defineProps<{
  guid: string
}>()

const { isOpened } = useDialog(props.guid)

void backend.ping()

const statusColor = computed(() => ({ pending: 'text-warning', success: 'text-success', fail: 'text-error' })[backend.status])

function close() {
  isOpened.value = false
}
</script>

<template>
  <v-dialog v-model="isOpened" :max-width="500">
    <v-card>
      <v-card-title>{{ $t('dialogs.backendStatus.title') }}</v-card-title>
      <v-card-text>
        <div>{{ $t('dialogs.backendStatus.status') }}</div>
        <div :class="['ml-2', 'mb-4', statusColor]">{{ $t(`constants.backendStatus.${backend.status}`) }}</div>

        <div>
          {{ $t('dialogs.backendStatus.description') }},
          <a class="text-accent" href="https://github.com/VueTorrent/vuetorrent-backend" target="_blank" rel="noopener noreferrer">
            {{ $t('dialogs.backendStatus.see_repo') }}
          </a>
        </div>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn color="error" @click="close">{{ $t('common.close') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
