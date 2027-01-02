<script setup lang="ts">
import { computed, ref } from 'vue'
import ChipColorIcon from '@/components/Core/ChipColorIcon.vue'
import PinButton from '@/components/Core/PinButton.vue'
import ServerPathField from '@/components/Core/ServerPathField.vue'
import { useChipColor, useI18nUtils } from '@/composables'
import { AppPreferences } from '@/constants/qbit'
import { HistoryKey, PathSelectionMode } from '@/constants/vuetorrent'
import {
  addPinnedSection,
  filterOutPinnedCopies,
  isValidCategoryName,
  resolveCategorySavePath,
  resolveFolderNameRules,
  sortPinnedFirst,
  SUBCATEGORY_SAVE_PATH_WEBAPI_VERSION,
  toServerFolderName,
  toSourceValue,
} from '@/helpers'
import { useAppStore, useCategoryStore, useChipColorStore, usePreferenceStore, useTagStore, useVueTorrentStore } from '@/stores'
import { AddTorrentParams } from '@/types/qbit/models'

const form = defineModel<AddTorrentParams>({ required: true })

const { t } = useI18nUtils()
const appStore = useAppStore()
const categoryStore = useCategoryStore()
const preferenceStore = usePreferenceStore()
const tagStore = useTagStore()
const vueTorrentStore = useVueTorrentStore()
const { getDefaultColor } = useChipColor()
const chipColorStore = useChipColorStore()

const contentLayoutOptions = [
  { title: t('common.useGlobalSettings'), value: null },
  { title: t('constants.contentLayout.original'), value: AppPreferences.ContentLayout.ORIGINAL },
  { title: t('constants.contentLayout.subfolder'), value: AppPreferences.ContentLayout.SUBFOLDER },
  { title: t('constants.contentLayout.nosubfolder'), value: AppPreferences.ContentLayout.NO_SUBFOLDER },
]
const stopConditionOptions = [
  { title: t('common.useGlobalSettings'), value: null },
  { title: t('constants.stopCondition.none'), value: AppPreferences.StopCondition.NONE },
  { title: t('constants.stopCondition.metadataReceived'), value: AppPreferences.StopCondition.METADATA_RECEIVED },
  { title: t('constants.stopCondition.filesChecked'), value: AppPreferences.StopCondition.FILES_CHECKED },
]

const downloadPathField = ref<typeof ServerPathField>()
const savePathField = ref<typeof ServerPathField>()
const savePathEdited = defineModel<boolean>('savePathEdited', { default: false })

const tagSearch = ref('')

const categorySearch = ref('')
const tagNames = computed(() => sortPinnedFirst(tagStore.tags, vueTorrentStore.isTagFavourite))
const categoryItems = computed(() =>
  addPinnedSection(
    categoryStore.categoryNodes.map(cat => ({ title: cat.name, value: cat.name })),
    item => vueTorrentStore.isCategoryFavourite(item.title)
  )
)
const category = computed<string | undefined, string | number | undefined>({
  get: () => form.value.category || categorySearch.value || undefined,
  set: value => (form.value.category = (value !== undefined && toSourceValue(categoryItems.value, value)) || undefined),
})

const isCategoryValid = computed(() => isValidCategoryName(category.value ?? ''))
const categoryErrors = computed(() => (isCategoryValid.value ? [] : [t('dialogs.category.nameInvalid')]))

const downloadPath = computed<string | undefined>({
  get: () => form.value.download_path || undefined,
  set: value => {
    form.value.use_download_path = !!value || false
    form.value.download_path = value || undefined
  },
})

function getLimit(value?: number) {
  return !value || value === -1 ? '' : (value / 1024).toString()
}

const downloadLimit = computed({
  get: () => getLimit(form.value.download_limit),
  set: value => {
    if (!value) {
      form.value.download_limit = undefined
    } else {
      const parsedValue = parseInt(value)
      if (parsedValue > 0) {
        form.value.download_limit = parsedValue * 1024
      }
    }
  },
})

const uploadLimit = computed({
  get: () => getLimit(form.value.upload_limit),
  set: value => {
    if (!value) {
      form.value.upload_limit = undefined
    } else {
      const parsedValue = parseInt(value)
      if (parsedValue > 0) {
        form.value.upload_limit = parsedValue * 1024
      }
    }
  },
})

const ratioLimit = computed({
  get: () => form.value.ratio_limit,
  set: val => (form.value.ratio_limit = val || undefined),
})

const seedingTimeLimit = computed({
  get: () => form.value.seeding_time_limit,
  set: val => (form.value.seeding_time_limit = val || undefined),
})

const inactiveSeedingTimeLimit = computed({
  get: () => form.value.inactive_seeding_time_limit,
  set: val => (form.value.inactive_seeding_time_limit = val || undefined),
})

/** @since WebAPI >= v2.10.4 (qBittorrent 5.0.0) */
const inheritsParentSavePath = computed(() => categoryStore.subcategoriesEnabled && appStore.isWebApiVersionAtLeast(SUBCATEGORY_SAVE_PATH_WEBAPI_VERSION))

/** @since WebAPI >= v2.16.0 (qBittorrent 5.3.0) */
const folderNameRules = computed(() => resolveFolderNameRules(appStore.isWebApiVersionAtLeast))

function getCategorySavePath(name?: string) {
  const category = categoryStore.getCategoryFromName(name)
  if (category && category.savePath.length > 0) {
    return category.savePath
  }
  if (name && isValidCategoryName(name) && inheritsParentSavePath.value) {
    // qBittorrent also derives paths for categories that do not exist yet.
    return resolveCategorySavePath(
      name,
      categoryName => categoryStore.getCategoryFromName(categoryName)?.savePath,
      preferenceStore.preferences!.save_path,
      segment => toServerFolderName(segment, folderNameRules.value, appStore.buildInfo?.platform)
    )
  }
}

function onAutomaticModeChanged(automatic: boolean | null) {
  if (automatic) return
  const path = getCategorySavePath(form.value.category)
  if (path !== undefined && form.value.save_path === path) {
    savePathEdited.value = true
  }
}

function onCategoryChanged() {
  if (!form.value.use_auto_tmm && savePathEdited.value) return

  const name = form.value.category
  const path = getCategorySavePath(name)
  if (path !== undefined) {
    form.value.save_path = path
  } else if (!categoryStore.getCategoryFromName(name)) {
    form.value.save_path = preferenceStore.preferences!.save_path
  }
}

function saveFields() {
  downloadPathField.value?.saveValueToHistory()
  savePathField.value?.saveValueToHistory()
}

function resetSavePathEdited() {
  savePathEdited.value = false
}

defineExpose({ saveFields, resetSavePathEdited, isCategoryValid })
</script>

<template>
  <v-row>
    <v-col cols="12" md="6">
      <v-combobox
        v-model="form.tags"
        v-model:search="tagSearch"
        :hide-no-data="false"
        :items="tagNames"
        :label="t('dialogs.add.params.tags')"
        chips
        clearable
        hide-details
        multiple
        autocomplete="tags">
        <template #prepend>
          <v-icon color="accent"> mdi-tag </v-icon>
        </template>
        <template #chip="{ item, props: chipProps }">
          <v-chip v-bind="chipProps" :color="chipColorStore.getColor('tag', item) ?? getDefaultColor('tag', item)" variant="flat">{{ item }}</v-chip>
        </template>
        <template #item="{ item, props: itemProps }">
          <v-list-item v-bind="itemProps">
            <template #prepend="{ isSelected }">
              <v-checkbox-btn :model-value="isSelected" :ripple="false" tabindex="-1" />
              <ChipColorIcon kind="tag" :name="item" />
            </template>
            <template #append>
              <PinButton :pinned="vueTorrentStore.isTagFavourite(item)" @toggle="vueTorrentStore.toggleTagFavourite(item)" />
            </template>
          </v-list-item>
        </template>
        <template #no-data>
          <v-list-item>
            <v-list-item-title v-if="tagSearch?.length > 0">
              {{ t('dialogs.add.params.no_tags_match', { query: tagSearch }) }}
            </v-list-item-title>
            <v-list-item-title v-else>
              {{ t('dialogs.add.params.no_tags') }}
            </v-list-item-title>
          </v-list-item>
        </template>
      </v-combobox>
    </v-col>

    <v-col cols="12" md="6">
      <v-combobox
        v-model="category"
        v-model:search="categorySearch"
        :hide-no-data="false"
        :items="categoryItems"
        :custom-filter="filterOutPinnedCopies"
        :return-object="false"
        :label="$t('dialogs.add.params.category')"
        :error-messages="categoryErrors"
        clearable
        hide-details="auto"
        autocomplete="categories"
        @update:model-value="onCategoryChanged">
        <template #prepend>
          <v-icon color="accent"> mdi-label </v-icon>
        </template>
        <template #prepend-inner>
          <ChipColorIcon v-if="category" kind="category" :name="category" />
        </template>
        <template #item="{ item, props: itemProps }">
          <v-list-item v-bind="itemProps">
            <template #prepend>
              <ChipColorIcon kind="category" :name="item.title" />
            </template>
            <template #append>
              <PinButton :pinned="vueTorrentStore.isCategoryFavourite(item.title)" @toggle="vueTorrentStore.toggleCategoryFavourite(item.title)" />
            </template>
          </v-list-item>
          <v-divider v-if="item.isLastPinned" thickness="3" />
        </template>
        <template #no-data>
          <v-list-item>
            <v-list-item-title v-if="categorySearch?.length > 0">
              {{ t('dialogs.add.params.no_categories_match', { query: categorySearch }) }}
            </v-list-item-title>
            <v-list-item-title v-else>
              {{ t('dialogs.add.params.no_categories') }}
            </v-list-item-title>
          </v-list-item>
        </template>
      </v-combobox>
    </v-col>

    <v-col cols="12">
      <ServerPathField
        ref="downloadPathField"
        v-model="downloadPath"
        :history-key="HistoryKey.TORRENT_PATH"
        :mode="PathSelectionMode.DIRECTORY"
        :disabled="form.use_auto_tmm"
        :title="t('dialogs.add.params.download_path')"
        hide-details>
        <template #prepend>
          <v-icon color="accent"> mdi-tray-arrow-down </v-icon>
        </template>
      </ServerPathField>
    </v-col>

    <v-col cols="12">
      <ServerPathField
        ref="savePathField"
        v-model="form.save_path"
        :history-key="HistoryKey.TORRENT_PATH"
        :mode="PathSelectionMode.DIRECTORY"
        :disabled="form.use_auto_tmm"
        :title="t('dialogs.add.params.save_path')"
        hide-details
        @update:model-value="savePathEdited = !!$event">
        <template #prepend>
          <v-icon color="accent"> mdi-content-save </v-icon>
        </template>
      </ServerPathField>
    </v-col>

    <v-col cols="12" md="6">
      <v-select
        v-model="form.content_layout"
        :items="contentLayoutOptions"
        :label="t('constants.contentLayout.title')"
        color="accent"
        hide-details
        rounded="xl"
        variant="solo-filled" />
    </v-col>

    <v-col cols="12" md="6">
      <v-select
        v-model="form.stop_condition"
        :items="stopConditionOptions"
        :label="t('constants.stopCondition.title')"
        color="accent"
        hide-details
        rounded="xl"
        variant="solo-filled" />
    </v-col>
  </v-row>

  <v-row>
    <v-col cols="12" md="6">
      <v-checkbox v-model="form.stopped" :label="t('dialogs.add.params.stopped')" color="accent" density="compact" hide-details />
    </v-col>
    <v-col cols="12" md="6">
      <v-checkbox v-model="form.add_to_top_of_queue" :label="t('dialogs.add.params.add_to_top_of_queue')" color="accent" density="compact" hide-details />
    </v-col>
    <v-col cols="12" md="6">
      <v-checkbox v-model="form.seed_mode" :label="t('dialogs.add.params.skip_checking')" color="accent" density="compact" hide-details />
    </v-col>
    <v-col cols="12" md="6">
      <v-checkbox
        v-model="form.use_auto_tmm"
        :label="t('dialogs.add.params.use_auto_tmm')"
        color="accent"
        density="compact"
        hide-details
        @update:model-value="onAutomaticModeChanged" />
    </v-col>
    <v-col v-if="appStore.isFeatureAvailable('5.1.0')" cols="12" md="6">
      <v-checkbox v-model="form.forced" :label="t('dialogs.add.params.forced')" color="accent" density="compact" hide-details />
    </v-col>
  </v-row>

  <v-row>
    <v-col cols="12">
      <v-expansion-panels>
        <v-expansion-panel color="primary" :title="$t('dialogs.add.params.limit_collapse')">
          <v-expansion-panel-text>
            <v-row>
              <v-col cols="12" md="6">
                <v-text-field v-model.number="downloadLimit" :label="$t('dialogs.add.params.download_limit')" hide-details suffix="KiB/s" type="number">
                  <template #prepend>
                    <v-icon color="accent"> mdi-download </v-icon>
                  </template>
                </v-text-field>
              </v-col>
              <v-col cols="12" md="6">
                <v-text-field v-model.number="uploadLimit" :label="$t('dialogs.add.params.upload_limit')" hide-details suffix="KiB/s" type="number">
                  <template #prepend>
                    <v-icon color="accent"> mdi-upload </v-icon>
                  </template>
                </v-text-field>
              </v-col>

              <v-col cols="12" md="4">
                <v-text-field v-model.number="ratioLimit" :hint="$t('dialogs.add.params.limit_hint')" :label="$t('dialogs.add.params.ratio_limit')" type="number" />
              </v-col>
              <v-col cols="12" md="4">
                <v-text-field
                  v-model.number="seedingTimeLimit"
                  :label="$t('dialogs.add.params.seeding_time_limit')"
                  :hint="$t('dialogs.add.params.limit_hint')"
                  :suffix="$t('units.minutes')"
                  type="number" />
              </v-col>
              <v-col cols="12" md="4">
                <v-text-field
                  v-model.number="inactiveSeedingTimeLimit"
                  :label="$t('dialogs.add.params.inactive_seeding_time_limit')"
                  :hint="$t('dialogs.add.params.limit_hint')"
                  :suffix="$t('units.minutes')"
                  type="number" />
              </v-col>
            </v-row>
          </v-expansion-panel-text>
        </v-expansion-panel>
      </v-expansion-panels>
    </v-col>
  </v-row>
</template>
