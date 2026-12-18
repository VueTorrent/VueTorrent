<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed, ref } from 'vue'
import ServerPathField from '@/components/Core/ServerPathField.vue'
import { useI18nUtils } from '@/composables'
import { FileLogAgeType } from '@/constants/qbit/AppPreferences'
import { HistoryKey, PathSelectionMode } from '@/constants/vuetorrent'
import { usePreferenceStore } from '@/stores'

const { t } = useI18nUtils()
const { draft: pref } = storeToRefs(usePreferenceStore())

const fileLogAgeTypeOptions = computed(() => [
  { title: t('constants.file_log_age_type.days', pref.value!.file_log_age), value: FileLogAgeType.DAYS },
  { title: t('constants.file_log_age_type.months', pref.value!.file_log_age), value: FileLogAgeType.MONTHS },
  { title: t('constants.file_log_age_type.years', pref.value!.file_log_age), value: FileLogAgeType.YEARS },
])

const fileLogPathField = ref<InstanceType<typeof ServerPathField>>()

defineExpose({
  saveHistory: () => {
    fileLogPathField.value?.saveValueToHistory()
  },
})
</script>

<template>
  <v-list>
    <v-list-subheader>{{ $t('settings.behavior.logs.subheader') }}</v-list-subheader>

    <v-list-item>
      <v-row>
        <v-col cols="12" sm="6">
          <v-checkbox v-model="pref!.file_log_enabled" hide-details :label="$t('settings.behavior.logs.file_log_enabled')" />
        </v-col>
        <v-col cols="12" sm="6">
          <ServerPathField
            ref="fileLogPathField"
            v-model="pref!.file_log_path"
            :history-key="HistoryKey.FILE_LOG_PATH"
            :mode="PathSelectionMode.DIRECTORY"
            :disabled="!pref!.file_log_enabled"
            hide-details
            :title="$t('settings.behavior.logs.file_log_path')" />
        </v-col>
      </v-row>
    </v-list-item>

    <v-divider class="mx-10 my-3" />

    <v-list-item>
      <v-row>
        <v-col cols="12" sm="6">
          <v-checkbox v-model="pref!.file_log_backup_enabled" :disabled="!pref!.file_log_enabled" hide-details :label="$t('settings.behavior.logs.file_log_backup_enabled')" />
        </v-col>
        <v-col cols="12" sm="6">
          <v-text-field
            v-model.number="pref!.file_log_max_size"
            :disabled="!pref!.file_log_enabled || !pref!.file_log_backup_enabled"
            type="number"
            hide-details
            :label="$t('settings.behavior.logs.file_log_max_size')"
            suffix="kiB" />
        </v-col>

        <v-col cols="6">
          <v-checkbox v-model="pref!.file_log_delete_old" :disabled="!pref!.file_log_enabled" hide-details :label="$t('settings.behavior.logs.file_log_delete_old')" />
        </v-col>
        <v-col cols="3">
          <v-text-field
            v-model.number="pref!.file_log_age"
            :disabled="!pref!.file_log_enabled || !pref!.file_log_delete_old"
            hide-details
            type="number"
            :label="$t('settings.behavior.logs.file_log_age')" />
        </v-col>
        <v-col cols="3">
          <v-select v-model="pref!.file_log_age_type" :disabled="!pref!.file_log_enabled || !pref!.file_log_delete_old" :items="fileLogAgeTypeOptions" hide-details />
        </v-col>
      </v-row>
    </v-list-item>

    <v-divider class="mt-3" />

    <v-list-item>
      <v-checkbox v-model="pref!.performance_warning" hide-details :label="$t('settings.behavior.performance_warning')" />
    </v-list-item>
  </v-list>
</template>

<style scoped></style>
