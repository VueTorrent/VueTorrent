<script lang="ts" setup>
import { storeToRefs } from 'pinia'
import { computed, defineAsyncComponent, onBeforeMount, ref } from 'vue'
import { toast } from 'vue3-toastify'
import AddTorrentFields from './AddTorrentFields.vue'
import HistoryField from '@/components/Core/HistoryField.vue'
import { useDialog, useI18nUtils } from '@/composables'
import { HistoryKey } from '@/constants/vuetorrent'
import { useAddTorrentStore, useAppStore, useDialogStore, useTorrentStore, useVueTorrentStore } from '@/stores'

const props = withDefaults(
  defineProps<{
    guid: string
    openSuddenly?: boolean
  }>(),
  {
    openSuddenly: false,
  }
)

const { isOpened } = useDialog(props.guid)
const { t } = useI18nUtils()
const addTorrentStore = useAddTorrentStore()
const { urls, files, form, addTorrentParams, isCategoryValid } = storeToRefs(addTorrentStore)
const appStore = useAppStore()
const torrentStore = useTorrentStore()
const vueTorrentStore = useVueTorrentStore()
const dialogStore = useDialogStore()

const fileOverflowDisplayLimit = 2

function isTorrentSource(url: string): boolean {
  return /^magnet:/i.test(url) || /^https?:\/\//i.test(url) || /^[0-9a-f]{40}$/i.test(url) || /^[0-9a-f]{64}$/i.test(url)
}

const torrentSources = computed(() =>
  urls.value
    .split('\n')
    .map(url => url.trim())
    .filter(isTorrentSource)
)
const canPreview = computed(() => (torrentSources.value.length > 0 || files.value.length > 0) && appStore.isFeatureAvailable('5.2.0'))

const cookieField = ref<typeof HistoryField>()
const addTorrentFields = ref<InstanceType<typeof AddTorrentFields>>()
const savePathEdited = ref(false)

const isFormValid = computed(() => (urls.value.length > 0 || files.value.length > 0) && isCategoryValid.value && (addTorrentFields.value?.isCategoryValid ?? true))

const cookie = computed({
  get: () => form.value.cookie,
  set: value => (form.value.cookie = value || undefined),
})

function resetForm() {
  if (addTorrentStore.resetForm()) addTorrentFields.value?.resetSavePathEdited()
}

function submit() {
  if (!isFormValid.value) return

  const payload = addTorrentStore.buildPayload()

  const torrentsCount = files.value.length + urls.value.split('\n').filter(url => url.trim().length).length
  void toast
    .promise(
      torrentStore.addTorrents(files.value, urls.value, payload),
      {
        pending: t('toast.add.pending'),
        error: t('toast.add.error', torrentsCount),
        success: t('toast.add.success', torrentsCount),
      },
      {
        autoClose: 1500,
      }
    )
    .then(() => {
      cookieField.value?.saveValueToHistory()
      addTorrentFields.value?.saveFields()
      resetForm()
      close()
    })
}

function close() {
  isOpened.value = false
}

function openPreview() {
  dialogStore.createDialog(
    defineAsyncComponent(() => import('./AddTorrentContentPreview.vue')),
    { sources: torrentSources.value, files: files.value, savePathEdited: savePathEdited.value }
  )
}

onBeforeMount(() => {
  addTorrentStore.tryInitForm()
})
</script>

<template>
  <v-dialog
    v-model="isOpened"
    :class="$vuetify.display.mobile ? '' : 'w-75'"
    :fullscreen="$vuetify.display.mobile"
    scrollable
    :transition="openSuddenly ? 'none' : 'dialog-bottom-transition'">
    <v-card>
      <v-card-title class="ios-margin">
        <v-toolbar color="transparent">
          <v-toolbar-title>{{ t('dialogs.add.title') }}</v-toolbar-title>
          <v-btn icon="mdi-close" @click="close" />
        </v-toolbar>
      </v-card-title>

      <v-card-text>
        <v-row>
          <v-col cols="12">
            <v-file-input
              v-model="files"
              :label="t('dialogs.add.files')"
              :show-size="vueTorrentStore.useBinarySize ? 1024 : 1000"
              accept=".torrent"
              counter
              multiple
              persistent-clear
              persistent-hint
              prepend-icon=""
              variant="outlined">
              <template #prepend>
                <v-icon color="accent"> mdi-paperclip </v-icon>
              </template>
              <template #selection="{ fileNames }">
                <template v-for="(filename, index) in fileNames">
                  <v-chip v-if="index < fileOverflowDisplayLimit" :key="filename" class="mr-2" color="accent" label size="small">
                    {{ filename }}
                  </v-chip>
                </template>
                <span v-if="fileNames.length > fileOverflowDisplayLimit" class="text-label-medium text-grey-darken-2 ml-2">
                  {{ t('dialogs.add.file_overflow', fileNames.length - fileOverflowDisplayLimit) }}
                </span>
              </template>
            </v-file-input>

            <v-textarea v-model="urls" :label="t('dialogs.add.links')" clearable>
              <template #prepend>
                <v-icon color="accent"> mdi-link </v-icon>
              </template>
            </v-textarea>

            <v-slide-y-transition>
              <HistoryField
                v-if="!!urls && !appStore.isFeatureAvailable('5.1.0')"
                ref="cookieField"
                v-model="cookie"
                :history-key="HistoryKey.COOKIE"
                clearable
                :label="$t('dialogs.add.cookie')"
                :placeholder="$t('dialogs.add.cookie_placeholder')">
                <template #prepend>
                  <v-icon color="accent"> mdi-cookie </v-icon>
                </template>
              </HistoryField>
            </v-slide-y-transition>
          </v-col>
        </v-row>

        <AddTorrentFields ref="addTorrentFields" v-model:save-path-edited="savePathEdited" :options="form" :params="addTorrentParams" />
      </v-card-text>

      <v-card-actions class="mb-2">
        <v-btn :text="$t('dialogs.add.reset_form')" color="error" variant="flat" @click="resetForm" />
        <v-spacer />
        <v-btn :disabled="!isFormValid" :text="$t('dialogs.add.submit')" color="accent" type="submit" variant="elevated" @click="submit" />
        <v-btn :disabled="!canPreview" :text="$t('dialogs.add.preview')" color="accent" variant="tonal" @click="openPreview" />
        <v-btn :text="$t('common.close')" color="" variant="flat" @click="close" />
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
