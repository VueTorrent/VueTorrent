import { afterEach, describe, expect, test } from 'vitest'
import i18n, { setI18nLocale } from './i18n'

// These keys are used by the settings / top bar / torrent detail UI. They come from Tolgee's
// English export and must be present in the bundled English fallback (see #3089).
const ENGLISH_MESSAGES: Record<string, string> = {
  'settings.saveError': 'Failed to save settings\n{message}',
  'settings.unsavedChanges.title': 'Unsaved changes',
  'settings.unsavedChanges.discard': 'Discard changes',
  'settings.unsavedChanges.leaveUnsaved': 'Leave unsaved',
  'settings.unsavedChanges.save': 'Save',
  'topbar.actions.settingsUnsaved': 'Open Settings (unsaved changes)',
  'topbar.overflow.settingsUnsaved': 'Settings (unsaved changes)',
  'torrent.error.invalid_metadata_received_from_swarm': 'invalid metadata received from swarm',
  'torrent.error.torrent_already_exists_in_session': 'torrent already exists in session',
  'torrent.error.out_of_memory': 'out of memory',
  'torrent.error.a_piece_layer_is_invalid': 'a piece layer is invalid',
  'torrent.error.v1_and_v2_hashes_do_not_describe_the_same_data': 'v1 and v2 hashes do not describe the same data',
  'torrent.properties.error': 'Error',
}

const PLURAL_KEY = 'settings.unsavedChanges.text'

function translate(key: string) {
  switch (key) {
    case 'settings.saveError':
      return i18n.global.t(key, { message: 'test error' })
    case PLURAL_KEY:
      return i18n.global.t(key, 2)
    default:
      return i18n.global.t(key)
  }
}

function expectedMessage(key: string) {
  switch (key) {
    case 'settings.saveError':
      return 'Failed to save settings\ntest error'
    case PLURAL_KEY:
      return 'You have 2 unsaved changes to the qBittorrent preferences.'
    default:
      return ENGLISH_MESSAGES[key]
  }
}

const keys = [...Object.keys(ENGLISH_MESSAGES), PLURAL_KEY]

afterEach(async () => {
  await setI18nLocale('en')
})

describe('i18n/english fallback', () => {
  test('resolves the 14 keys used by the settings and torrent detail UI', () => {
    expect(i18n.global.locale.value).toBe('en')
    for (const key of keys) {
      expect(translate(key), key).toBe(expectedMessage(key))
    }
  })

  test('non-English locales without these keys fall back to English', async () => {
    expect(await setI18nLocale('de')).toBe(true)
    expect(i18n.global.locale.value).toBe('de')
    for (const key of keys) {
      expect(translate(key), key).toBe(expectedMessage(key))
    }
  })

  test('unknown locales still resolve these keys through the English fallback', async () => {
    expect(await loadOrSwitchUnknownLocale()).toBe(true)
    expect(i18n.global.locale.value).toBe('xx')
    for (const key of keys) {
      expect(translate(key), key).toBe(expectedMessage(key))
    }
  })
})

async function loadOrSwitchUnknownLocale() {
  return setI18nLocale('xx')
}
