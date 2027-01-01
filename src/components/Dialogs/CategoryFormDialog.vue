<script setup lang="ts">
import { computed, onBeforeMount, reactive, ref } from 'vue'
import { VForm } from 'vuetify/components/VForm'
import ChipColorField from '@/components/Core/ChipColorField.vue'
import ServerPathField from '@/components/Core/ServerPathField.vue'
import { useDialog, useI18nUtils } from '@/composables'
import { HistoryKey, PathSelectionMode } from '@/constants/vuetorrent'
import { isValidCategoryName, joinPath, resolveCategorySavePath, resolveFolderNameRules, SUBCATEGORY_SAVE_PATH_WEBAPI_VERSION, toServerFolderName } from '@/helpers'
import { useAppStore, useCategoryStore, useChipColorStore, usePreferenceStore } from '@/stores'
import { Category } from '@/types/qbit/models'
import { ShareLimitActionString, ShareLimitsModeString } from '@/types/vuetorrent'

type LimitType = 'global' | 'unlimited' | 'custom'
const GLOBAL = -2
const UNLIMITED = -1

const CATEGORY_SHARE_LIMITS_WEBAPI_VERSION = '2.16.2'

const props = defineProps<{
  guid: string
  initialCategory?: Category
  /** Pre-filled name when creating a category, e.g. `Parent/` for a subcategory. */
  initialName?: string
}>()

const emit = defineEmits<{
  submit: [Category]
}>()

const { t } = useI18nUtils()
const appStore = useAppStore()
const categoryStore = useCategoryStore()
const chipColorStore = useChipColorStore()
const preferenceStore = usePreferenceStore()
const { isOpened } = useDialog(props.guid)

const color = ref<string | null>(null)
const isColorChanged = ref(false)

function setColor(value: string | null) {
  color.value = value
  isColorChanged.value = true
}

const isFormValid = ref(false)
const isSubmitting = ref(false)
const nameRules = [
  (v: string) => !!v || t('dialogs.category.nameRequired'),
  (v: string) => isValidCategoryName(v) || t('dialogs.category.nameInvalid'),
  (v: string) => isSubmitting.value || v === props.initialCategory?.name || !categoryStore.getCategoryFromName(v) || t('dialogs.category.nameExists'),
]
const isNameLocked = computed(() => !!props.initialCategory && categoryStore.subcategoriesEnabled)
const downloadPathField = ref<InstanceType<typeof ServerPathField>>()
const savePathField = ref<InstanceType<typeof ServerPathField>>()

const formData = reactive<Category>({
  name: '',
  savePath: '',
  downloadPathEnabled: false,
  downloadPath: '',
})

const supportsShareLimits = computed(() => appStore.isWebApiVersionAtLeast(CATEGORY_SHARE_LIMITS_WEBAPI_VERSION))

/**
 * The save path qBittorrent uses if the category has none of its own.
 * @since WebAPI >= v2.9.0 (qBittorrent 4.6.0)
 */
const savePathPlaceholder = computed(() => {
  const defaultSavePath = preferenceStore.preferences?.save_path
  const name = formData.name
  if (!categoryStore.subcategoriesEnabled || !defaultSavePath || !isValidCategoryName(name)) return
  if (name === '') return defaultSavePath

  const platform = appStore.buildInfo?.platform
  const separator = platform === 'windows' ? '\\' : '/'
  const rules = resolveFolderNameRules(appStore.isWebApiVersionAtLeast)
  function toFolderName(segment: string) {
    return toServerFolderName(segment, rules, platform)
  }

  const path = appStore.isWebApiVersionAtLeast(SUBCATEGORY_SAVE_PATH_WEBAPI_VERSION)
    ? resolveCategorySavePath(
        name,
        // The edited category's stored path must not show up once the field is cleared.
        ancestor => (ancestor === name ? undefined : categoryStore.getCategoryFromName(ancestor)?.savePath),
        defaultSavePath,
        toFolderName
      )
    : joinPath(defaultSavePath, name.split('/').map(toFolderName).join('/'), separator)

  // Stored category paths use `/` on every platform.
  return platform === 'windows' ? path.replaceAll('/', separator) : path
})

type LimitField = { type: LimitType; value: number }
const ratioLimit = reactive<LimitField>({ type: 'global', value: 1 })
const seedingTimeLimit = reactive<LimitField>({ type: 'global', value: 1440 })
const inactiveSeedingTimeLimit = reactive<LimitField>({ type: 'global', value: 1440 })
const shareLimitsMode = ref<ShareLimitsModeString>('Default')
const shareLimitAction = ref<ShareLimitActionString>('Default')

const limitTypes = computed(() => [
  { title: t('common.useGlobalSettings'), value: 'global' },
  { title: t('dialogs.category.shareLimits.unlimited'), value: 'unlimited' },
  { title: t('dialogs.category.shareLimits.custom'), value: 'custom' },
])

const shareLimitsModes = computed<{ title: string; value: ShareLimitsModeString }[]>(() => [
  { title: t('common.useGlobalSettings'), value: 'Default' },
  { title: t('constants.shareLimitsMode.matchAny'), value: 'MatchAny' },
  { title: t('constants.shareLimitsMode.matchAll'), value: 'MatchAll' },
])

const shareLimitActions = computed<{ title: string; value: ShareLimitActionString }[]>(() => [
  { title: t('common.useGlobalSettings'), value: 'Default' },
  { title: t('constants.shareLimitAction.stopTorrent'), value: 'Stop' },
  { title: t('constants.shareLimitAction.removeTorrent'), value: 'Remove' },
  { title: t('constants.shareLimitAction.removeTorrentAndFiles'), value: 'RemoveWithContent' },
  { title: t('constants.shareLimitAction.torrentSuperseeding'), value: 'EnableSuperSeeding' },
])

const limitValueRules = [(v: string | number) => (v !== '' && v !== null && Number.isFinite(Number(v)) && Number(v) >= 0) || t('dialogs.category.shareLimits.invalid')]
const integerValueRules = [...limitValueRules, (v: string | number) => Number.isInteger(Number(v)) || t('dialogs.category.shareLimits.invalid')]

function loadLimit(field: LimitField, limit?: number) {
  if (limit === undefined || limit === null || limit === GLOBAL) {
    field.type = 'global'
  } else if (limit < 0) {
    field.type = 'unlimited'
  } else {
    field.type = 'custom'
    field.value = limit
  }
}

function dumpLimit(field: LimitField) {
  switch (field.type) {
    case 'global':
      return GLOBAL
    case 'unlimited':
      return UNLIMITED
    case 'custom':
      return Number(field.value)
  }
}

function buildPayload(): Category {
  const payload: Category = { ...formData }
  if (supportsShareLimits.value) {
    payload.ratioLimit = dumpLimit(ratioLimit)
    payload.seedingTimeLimit = dumpLimit(seedingTimeLimit)
    payload.inactiveSeedingTimeLimit = dumpLimit(inactiveSeedingTimeLimit)
    payload.shareLimitsMode = shareLimitsMode.value
    payload.shareLimitAction = shareLimitAction.value
  }
  return payload
}

async function submit() {
  if (!isFormValid.value || isSubmitting.value) return
  isSubmitting.value = true

  savePathField.value?.saveValueToHistory()
  downloadPathField.value?.saveValueToHistory()

  const payload = buildPayload()
  try {
    if (props.initialCategory) {
      await categoryStore.editCategory(payload, props.initialCategory.name === payload.name ? undefined : props.initialCategory.name)
    } else {
      await categoryStore.createCategory(payload)
    }
  } catch (error) {
    isSubmitting.value = false
    throw error
  }

  if (isColorChanged.value) chipColorStore.setColor('category', [payload.name], color.value)

  emit('submit', payload)

  close()
}

function close() {
  isOpened.value = false
}

onBeforeMount(() => {
  formData.name = props.initialCategory?.name || props.initialName || ''
  color.value = (props.initialCategory && chipColorStore.getColor('category', props.initialCategory.name)) || null
  formData.savePath = props.initialCategory?.savePath || ''
  formData.downloadPathEnabled = props.initialCategory?.downloadPathEnabled || false
  formData.downloadPath = props.initialCategory?.downloadPath || ''

  loadLimit(ratioLimit, props.initialCategory?.ratioLimit)
  loadLimit(seedingTimeLimit, props.initialCategory?.seedingTimeLimit)
  loadLimit(inactiveSeedingTimeLimit, props.initialCategory?.inactiveSeedingTimeLimit)
  shareLimitsMode.value = props.initialCategory?.shareLimitsMode ?? 'Default'
  shareLimitAction.value = props.initialCategory?.shareLimitAction ?? 'Default'
})
</script>

<template>
  <v-dialog v-model="isOpened">
    <v-card>
      <v-card-title>{{ $t(`dialogs.category.title.${initialCategory ? 'edit' : 'create'}`) }}</v-card-title>
      <v-card-text>
        <v-form ref="form" v-model="isFormValid" @submit.prevent @keydown.enter.prevent="submit">
          <v-text-field v-if="!!initialCategory && !isNameLocked" :model-value="initialCategory.name" disabled :label="$t('dialogs.category.oldName')" />
          <v-text-field v-model="formData.name" :rules="nameRules" :autofocus="!initialCategory" :disabled="isNameLocked" :label="$t('dialogs.category.name')" />
          <ChipColorField v-if="chipColorStore.isAvailable" :model-value="color" kind="category" :name="formData.name" @update:model-value="setColor" />
          <server-path-field
            ref="savePathField"
            :model-value="formData.savePath || undefined"
            :history-key="HistoryKey.TORRENT_PATH"
            :mode="PathSelectionMode.DIRECTORY"
            :title="t('dialogs.category.savePath')"
            :placeholder="savePathPlaceholder"
            persistent-placeholder
            hide-details
            @update:model-value="formData.savePath = $event ?? ''">
            <template #prepend>
              <v-icon color="accent">mdi-content-save</v-icon>
            </template>
          </server-path-field>
          <v-checkbox v-model="formData.downloadPathEnabled" hide-details density="compact" :label="t('dialogs.category.downloadPathEnabled')" />
          <server-path-field
            ref="downloadPathField"
            v-model="formData.downloadPath"
            :history-key="HistoryKey.TORRENT_PATH"
            :mode="PathSelectionMode.DIRECTORY"
            :title="t('dialogs.category.downloadPath')"
            :disabled="!formData.downloadPathEnabled"
            hide-details>
            <template #prepend>
              <v-icon color="accent">mdi-tray-arrow-down</v-icon>
            </template>
          </server-path-field>
          <template v-if="supportsShareLimits">
            <v-divider class="my-3" />
            <div class="text-subtitle-1 mb-2">{{ $t('dialogs.category.shareLimits.title') }}</div>
            <v-row dense>
              <template
                v-for="limit in [
                  { field: ratioLimit, label: $t('dialogs.share_limit.ratio_limit'), rules: limitValueRules, step: 0.05 },
                  { field: seedingTimeLimit, label: $t('dialogs.share_limit.seeding_time_limit'), rules: integerValueRules, step: 1 },
                  { field: inactiveSeedingTimeLimit, label: $t('dialogs.share_limit.inactive_seeding_time_limit'), rules: integerValueRules, step: 1 },
                ]"
                :key="limit.label">
                <v-col cols="6">
                  <v-select v-model="limit.field.type" :items="limitTypes" :label="limit.label" density="compact" hide-details />
                </v-col>
                <v-col cols="6">
                  <v-text-field
                    v-if="limit.field.type === 'custom'"
                    v-model="limit.field.value"
                    type="number"
                    min="0"
                    :step="limit.step"
                    :rules="limit.rules"
                    :label="limit.label"
                    density="compact" />
                </v-col>
              </template>
              <v-col cols="12" sm="6">
                <v-select v-model="shareLimitsMode" :items="shareLimitsModes" :label="$t('dialogs.share_limit.mode')" density="compact" hide-details />
              </v-col>
              <v-col cols="12" sm="6">
                <v-select v-model="shareLimitAction" :items="shareLimitActions" :label="$t('settings.bittorrent.seedLimits.then')" density="compact" hide-details />
              </v-col>
            </v-row>
          </template>
          <v-scroll-x-transition>
            <div v-if="!!initialCategory && initialCategory.name !== formData.name" class="text-warning">
              <v-icon>mdi-alert</v-icon>
              {{ $t('dialogs.category.warnEdit') }}
            </div>
          </v-scroll-x-transition>
        </v-form>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn color="error" @click="close">
          {{ $t('common.cancel') }}
        </v-btn>
        <v-btn color="accent" :disabled="!isFormValid" @click="submit">
          {{ $t('common.save') }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped></style>
