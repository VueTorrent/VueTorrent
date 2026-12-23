<script setup lang="ts">
import { computed, ref } from 'vue'
import AddTorrentParamsForm from './AddTorrentParamsForm.vue'
import { useI18nUtils } from '@/composables'
import { AddTorrentParams } from '@/types/qbit/models'
import { AddTorrentOptions } from '@/types/vuetorrent'

const props = defineProps<{
  options: AddTorrentOptions
  params: AddTorrentParams
}>()

const savePathEdited = defineModel<boolean>('savePathEdited', { default: false })

const { t } = useI18nUtils()

const paramsForm = ref<InstanceType<typeof AddTorrentParamsForm>>()

// Both objects are reactive and edited in place.
const options = computed(() => props.options)
const params = computed(() => props.params)

const rename = computed({
  get: () => options.value.rename,
  set: value => (options.value.rename = value || undefined),
})

defineExpose({
  saveFields: () => paramsForm.value?.saveFields(),
  resetSavePathEdited: () => paramsForm.value?.resetSavePathEdited(),
  isCategoryValid: computed(() => paramsForm.value?.isCategoryValid ?? true),
})
</script>

<template>
  <v-row>
    <v-col cols="12">
      <v-text-field v-model="rename" clearable hide-details :label="t('dialogs.add.rename')">
        <template #prepend>
          <v-icon color="accent"> mdi-rename </v-icon>
        </template>
      </v-text-field>
    </v-col>
  </v-row>

  <v-row>
    <v-col cols="12" md="6">
      <v-checkbox v-model="options.sequentialDownload" :label="t('dialogs.add.sequential_download')" color="accent" density="compact" hide-details />
    </v-col>
    <v-col cols="12" md="6">
      <v-checkbox v-model="options.firstLastPiecePrio" :label="t('dialogs.add.first_last_piece_prio')" color="accent" density="compact" hide-details />
    </v-col>
  </v-row>

  <AddTorrentParamsForm ref="paramsForm" v-model:save-path-edited="savePathEdited" :model-value="params" />
</template>
