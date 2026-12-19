import { acceptHMRUpdate, defineStore } from 'pinia'
import { computed, ref, toRaw } from 'vue'
import { useTask } from 'vue-concurrency'
import { getPreferencesDiff } from '@/helpers/preferences'
import qbit from '@/services/qbit'
import AppPreferences from '@/types/qbit/models/AppPreferences'
import { AppPreferencesPayload } from '@/types/qbit/payloads'

export const usePreferenceStore = defineStore(
  'preferences',
  () => {
    const task = useTask(function* () {
      yield fetchPreferences()
    }).drop()

    /** Server snapshot. Written to by fetch. */
    const preferences = ref<AppPreferences>()
    /** Local copy edited by the settings UI. */
    const draft = ref<AppPreferences>()

    /** Only the keys of `draft` that differ from the server snapshot. */
    const diff = computed<AppPreferencesPayload>(() => {
      if (!preferences.value || !draft.value) return {}
      return getPreferencesDiff(preferences.value, draft.value)
    })

    const isDirty = computed(() => Object.keys(diff.value).length > 0)

    function resetDraft() {
      draft.value = preferences.value ? structuredClone(toRaw(preferences.value)) : undefined
    }

    async function fetchPreferences() {
      preferences.value = await qbit.getPreferences()
      resetDraft()
    }

    /**
     * Refetch the server snapshot but keep unsaved edits in the draft.
     * @param overwrite keys the server just changed: they take the server value even if edited in the draft.
     */
    async function refreshPreferences(overwrite: (keyof AppPreferences)[] = []) {
      const fresh = await qbit.getPreferences()
      const pendingEdits: AppPreferencesPayload = { ...diff.value }
      for (const key of overwrite) delete pendingEdits[key]
      preferences.value = fresh
      resetDraft()
      if (draft.value) Object.assign(draft.value, pendingEdits)
    }

    async function setPreferences(newPref: AppPreferencesPayload) {
      await qbit.setPreferences(newPref)
    }

    /**
     * Save only the given preferences, leaving all other unsaved edits in the draft untouched.
     * No refetch is done.
     */
    async function patchPreferences(payload: AppPreferencesPayload) {
      await setPreferences(payload)
      if (preferences.value) Object.assign(preferences.value, payload)
      if (draft.value) Object.assign(draft.value, payload)
    }

    /** Sends only the edited values and merges them into the snapshot, without refetching. */
    async function saveDraft() {
      const payload = { ...diff.value }
      if (Object.keys(payload).length > 0) {
        await patchPreferences(payload)
      }
    }

    return {
      preferences,
      draft,
      diff,
      isDirty,
      resetDraft,
      fetchPreferences: task.perform,
      refreshPreferences,
      patchPreferences,
      saveDraft,
    }
  },
  {
    persist: [
      {
        storage: sessionStorage,
        omit: ['draft.web_ui_password'],
      },
    ],
  }
)

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(usePreferenceStore, import.meta.hot))
}
