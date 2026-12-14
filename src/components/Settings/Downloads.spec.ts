import { mount, VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'
import Downloads from './Downloads.vue'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { useAppStore, usePreferenceStore } from '@/stores'
import AppPreferences from '@/types/qbit/models/AppPreferences'

vi.mock('@/services/qbit', () => ({
  default: { getDirectoryContent: vi.fn().mockResolvedValue([]) },
}))

const LEGACY_LABELS = ['Copy .torrent files to', 'Copy .torrent files for finished downloads to']
const BACKUP_LABELS = ['Store backup in', 'When torrent finished move backup to', 'Remove backup when removing torrent']

let wrapper: VueWrapper

function mountDownloads(webApiVersion: string, prefs: Partial<AppPreferences>) {
  useAppStore().webApiVersion = webApiVersion
  usePreferenceStore().preferences = { scan_dirs: {}, ...prefs } as AppPreferences

  wrapper = mount(Downloads, {
    global: { plugins: [i18n, vuetify] },
    attachTo: document.body,
  })
  return wrapper
}

function pathInputs() {
  return wrapper.findAll<HTMLInputElement>('input[role="combobox"]')
}

describe('Downloads.vue .torrent files backup settings', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useAppStore().version = '5.0.0'
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    )
  })

  afterEach(() => {
    wrapper?.unmount()
  })

  test('WebAPI < 2.16.0 shows the legacy export_dir rows and hides the backup section', async () => {
    mountDownloads('2.15.1', { export_dir: '/export', export_dir_fin: '' })
    await nextTick()

    const text = wrapper.text()
    LEGACY_LABELS.forEach(label => expect(text).toContain(label))
    expect(text).not.toContain('Store backup .torrent file')
    BACKUP_LABELS.forEach(label => expect(text).not.toContain(label))
  })

  test('WebAPI >= 2.16.0 shows the backup section and hides the legacy rows', async () => {
    mountDownloads('2.16.0', {
      torrent_files_backup_enabled: true,
      torrent_files_backup_dir: 'backup',
      torrent_files_finished_backup_dir_enabled: false,
      torrent_files_finished_backup_dir: 'backup',
      remove_torrent_file_backup: false,
    })
    await nextTick()

    const text = wrapper.text()
    expect(text).toContain('Store backup .torrent file')
    BACKUP_LABELS.forEach(label => expect(text).toContain(label))
    LEGACY_LABELS.forEach(label => expect(text).not.toContain(label))
  })

  test('backup dir fields are disabled by their checkbox but keep their value', async () => {
    mountDownloads('2.16.0', {
      torrent_files_backup_enabled: true,
      torrent_files_backup_dir: '/backup/a',
      torrent_files_finished_backup_dir_enabled: false,
      torrent_files_finished_backup_dir: '/backup/b',
      remove_torrent_file_backup: false,
    })
    await nextTick()

    const backupInput = pathInputs().find(i => i.element.value === '/backup/a')!
    const finishedInput = pathInputs().find(i => i.element.value === '/backup/b')!
    expect(backupInput.element.disabled).toBe(false)
    expect(finishedInput.element.disabled).toBe(true)

    usePreferenceStore().preferences!.torrent_files_backup_enabled = false
    await nextTick()

    expect(backupInput.element.disabled).toBe(true)
    expect(usePreferenceStore().preferences!.torrent_files_backup_dir).toBe('/backup/a')
    expect(usePreferenceStore().preferences!.torrent_files_finished_backup_dir).toBe('/backup/b')
  })

  test('legacy: unticking an export_dir checkbox clears the corresponding path', async () => {
    mountDownloads('2.15.1', { export_dir: '/export', export_dir_fin: '/export/finished' })
    await nextTick()

    // Only the two legacy checkboxes are ticked, since every other preference is undefined in this test
    const [firstLegacy, secondLegacy] = wrapper.findAll<HTMLInputElement>('input[type="checkbox"]').filter(c => c.element.checked)
    expect(secondLegacy).toBeDefined()

    await firstLegacy.setValue(false)
    expect(usePreferenceStore().preferences!.export_dir).toBe('')
    expect(usePreferenceStore().preferences!.export_dir_fin).toBe('/export/finished')

    await secondLegacy.setValue(false)
    expect(usePreferenceStore().preferences!.export_dir_fin).toBe('')
  })
})
