<script setup lang="ts">
import { ref } from 'vue'
import { toast } from 'vue3-toastify'
import { VForm } from 'vuetify/components/VForm'
import { useDialog, useI18nUtils } from '@/composables'
import { applySettingsImport, parseSettingsImport } from '@/helpers'
import { backend } from '@/services/backend'

const props = defineProps<{
  guid: string
}>()

const { t } = useI18nUtils()
const { isOpened } = useDialog(props.guid)

const form = ref<VForm>()
const isFormValid = ref(false)
const isSubmitting = ref(false)
const settings = ref('')

const rules = [(v: string) => !!v || t('dialogs.importSettings.required'), (v: string) => parseSettingsImport(v) !== null || t('dialogs.importSettings.valid')]

function close() {
  isOpened.value = false
}

async function submit() {
  if (isSubmitting.value) return
  await form.value?.validate()
  if (!isFormValid.value) return

  isSubmitting.value = true
  try {
    const result = await applySettingsImport(settings.value, localStorage, backend)
    if (!result.ok) {
      if (result.error === 'backend') {
        toast.error(t('dialogs.importSettings.backendError'))
      } else if (result.error === 'storage') {
        toast.error(t('dialogs.importSettings.storageError'))
      } else {
        toast.error(t('dialogs.importSettings.valid'))
      }
      return
    }

    location.reload()
  } catch {
    toast.error(t('dialogs.importSettings.storageError'))
  } finally {
    isSubmitting.value = false
  }
  }
}
</script>

<template>
  <v-dialog v-model="isOpened" max-width="500">
    <v-card :title="$t('dialogs.importSettings.title')">
      <v-card-text>
        <v-form ref="form" v-model="isFormValid" @submit.prevent @keydown.enter.prevent="submit">
          <v-textarea v-model="settings" clearable :rules="rules" />
        </v-form>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn color="error" :disabled="isSubmitting" @click="close">
          {{ $t('common.cancel') }}
        </v-btn>
        <v-btn color="accent" :disabled="!isFormValid || isSubmitting" :loading="isSubmitting" @click="submit">
          {{ $t('common.save') }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
