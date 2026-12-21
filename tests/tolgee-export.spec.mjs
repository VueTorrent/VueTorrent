import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, test } from 'vitest'
import { keysMissingFromExport, mergeEnglishMessages, mergeTolgeeExport } from '../scripts/merge-tolgee-export.mjs'
import en from '../src/locales/en.json'

const tempDirs = []

function makeTempDirs(exportedFiles, localFiles) {
  const root = mkdtempSync(join(tmpdir(), 'tolgee-export-'))
  tempDirs.push(root)
  const exportDir = join(root, 'export')
  const localesDir = join(root, 'locales')
  mkdirSync(exportDir)
  mkdirSync(localesDir)
  for (const [name, contents] of Object.entries(exportedFiles)) {
    writeFileSync(join(exportDir, name), typeof contents === 'string' ? contents : JSON.stringify(contents, null, 2) + '\n')
  }
  for (const [name, contents] of Object.entries(localFiles)) {
    writeFileSync(join(localesDir, name), typeof contents === 'string' ? contents : JSON.stringify(contents, null, 2) + '\n')
  }
  return { exportDir, localesDir }
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe('mergeEnglishMessages', () => {
  test('keeps repository-only English keys and lets the export override shared ones', () => {
    const exported = {
      common: { cancel: 'Cancel', close: 'Close' },
      settings: { saveSuccess: 'Settings saved!' },
    }
    const local = {
      _comments: 'local comment',
      common: { cancel: 'Old cancel', saveError: 'Failed to save settings\n{message}' },
      settings: {
        saveSuccess: 'Old settings saved',
        unsavedChanges: { title: 'Unsaved changes', text: 'One change | Many changes' },
      },
      torrent: { error: { out_of_memory: 'out of memory' } },
    }

    const merged = mergeEnglishMessages(exported, local)

    expect(merged).toEqual({
      _comments: 'local comment',
      common: { cancel: 'Cancel', saveError: 'Failed to save settings\n{message}', close: 'Close' },
      settings: {
        saveSuccess: 'Settings saved!',
        unsavedChanges: { title: 'Unsaved changes', text: 'One change | Many changes' },
      },
      torrent: { error: { out_of_memory: 'out of memory' } },
    })
    // The inputs must not be modified: the export object is still the untouched Tolgee data.
    expect(local.common.cancel).toBe('Old cancel')
    expect(local.settings.saveSuccess).toBe('Old settings saved')
    expect(exported.common.saveError).toBeUndefined()
    expect(exported.torrent).toBeUndefined()
  })

  test('adds keys that only exist in the export', () => {
    expect(mergeEnglishMessages({ common: { newKey: 'New' } }, { common: { oldKey: 'Old' } })).toEqual({
      common: { oldKey: 'Old', newKey: 'New' },
    })
  })

  test('lets the export replace a whole value when the two types differ', () => {
    expect(mergeEnglishMessages({ a: { b: 'from export' } }, { a: 'from local' })).toEqual({ a: { b: 'from export' } })
    expect(mergeEnglishMessages({ a: 'from export' }, { a: { b: 'from local' } })).toEqual({ a: 'from export' })
    expect(mergeEnglishMessages({ list: ['new'] }, { list: ['old'] })).toEqual({ list: ['new'] })
  })
})

describe('keysMissingFromExport', () => {
  test('lists repository-only keys as dot-separated leaf paths', () => {
    const exported = { common: { cancel: 'Cancel' }, settings: { saveSuccess: 'Saved' } }
    const local = {
      common: { cancel: 'Old cancel', saveError: 'Failed\n{message}' },
      settings: { saveSuccess: 'Old', unsavedChanges: { title: 'Unsaved changes', text: 'One | Many' } },
      torrent: { error: { out_of_memory: 'out of memory' } },
    }

    expect(keysMissingFromExport(exported, local)).toEqual(['common.saveError', 'settings.unsavedChanges.title', 'settings.unsavedChanges.text', 'torrent.error.out_of_memory'])
  })
})

describe('mergeTolgeeExport', () => {
  test('merges en.json and replaces the other locale files with the export', () => {
    const { exportDir, localesDir } = makeTempDirs(
      {
        'en.json': {
          _comments: 'Tolgee export',
          common: { cancel: 'Cancel', close: 'Close' },
          settings: { saveSuccess: 'Settings saved!' },
        },
        'fr.json': { _comments: 'Export fr', common: { cancel: 'Annuler' } },
      },
      {
        'en.json': {
          _comments: 'Old generated comment',
          common: { cancel: 'Old cancel', saveError: 'Failed to save settings\n{message}' },
          settings: {
            saveSuccess: 'Old settings saved',
            unsavedChanges: { title: 'Unsaved changes', text: 'One change | Many changes' },
          },
          torrent: { error: { out_of_memory: 'out of memory' } },
        },
        'fr.json': { _comments: 'Old fr', common: { cancel: 'Ancien', extra: 'Ancienne clé' } },
        'de.json': { _comments: 'Existing locale missing from the export', common: { cancel: 'Abbrechen' } },
        'index.ts': '// generated by tolgee-action\n',
      }
    )

    const summary = mergeTolgeeExport(exportDir, localesDir)

    expect(summary.updatedLocales).toEqual(['en.json', 'fr.json'])
    expect(summary.preservedKeys).toEqual(['common.saveError', 'settings.unsavedChanges.title', 'settings.unsavedChanges.text', 'torrent.error.out_of_memory'])

    const en = JSON.parse(readFileSync(join(localesDir, 'en.json'), 'utf8'))
    expect(en).toEqual({
      _comments: 'Tolgee export',
      common: { cancel: 'Cancel', saveError: 'Failed to save settings\n{message}', close: 'Close' },
      settings: {
        saveSuccess: 'Settings saved!',
        unsavedChanges: { title: 'Unsaved changes', text: 'One change | Many changes' },
      },
      torrent: { error: { out_of_memory: 'out of memory' } },
    })
    // The repository order is kept so the generated diff only contains real changes.
    expect(Object.keys(en.common)).toEqual(['cancel', 'saveError', 'close'])
    expect(readFileSync(join(localesDir, 'en.json'), 'utf8').endsWith('\n')).toBe(true)

    // Non-English locales stay completely Tolgee-managed: local-only keys are not kept.
    expect(JSON.parse(readFileSync(join(localesDir, 'fr.json'), 'utf8'))).toEqual({
      _comments: 'Export fr',
      common: { cancel: 'Annuler' },
    })
    // Files the export does not mention are left alone (including the generated index.ts).
    expect(JSON.parse(readFileSync(join(localesDir, 'de.json'), 'utf8'))).toEqual({
      _comments: 'Existing locale missing from the export',
      common: { cancel: 'Abbrechen' },
    })
    expect(readFileSync(join(localesDir, 'index.ts'), 'utf8')).toBe('// generated by tolgee-action\n')
  })

  test('copies exported locale files that do not exist in the repository yet', () => {
    const { exportDir, localesDir } = makeTempDirs({ 'en.json': { common: { cancel: 'Cancel' } } }, {})
    const summary = mergeTolgeeExport(exportDir, localesDir)
    expect(summary.preservedKeys).toEqual([])
    expect(JSON.parse(readFileSync(join(localesDir, 'en.json'), 'utf8'))).toEqual({ common: { cancel: 'Cancel' } })
  })

  test('keeps every key when the repository already matches the export', () => {
    const messages = { _comments: 'Tolgee export', common: { cancel: 'Cancel' }, settings: { saveError: 'Failed\n{message}' } }
    const { exportDir, localesDir } = makeTempDirs({ 'en.json': messages }, { 'en.json': messages })
    const summary = mergeTolgeeExport(exportDir, localesDir)
    expect(summary.preservedKeys).toEqual([])
    expect(JSON.parse(readFileSync(join(localesDir, 'en.json'), 'utf8'))).toEqual(messages)
  })

  test('fails without touching any locale when the export directory is missing or empty', () => {
    const { exportDir, localesDir } = makeTempDirs({}, { 'en.json': { common: { cancel: 'Old' } } })
    expect(() => mergeTolgeeExport(exportDir, localesDir)).toThrow(/No locale JSON files found/)
    expect(JSON.parse(readFileSync(join(localesDir, 'en.json'), 'utf8'))).toEqual({ common: { cancel: 'Old' } })
    expect(() => mergeTolgeeExport(join(exportDir, 'does-not-exist'), localesDir)).toThrow(/ENOENT/)
    expect(JSON.parse(readFileSync(join(localesDir, 'en.json'), 'utf8'))).toEqual({ common: { cancel: 'Old' } })
  })

  test('fails without touching any locale when one exported file is malformed', () => {
    const { exportDir, localesDir } = makeTempDirs(
      { 'en.json': { common: { cancel: 'Cancel' } }, 'fr.json': '{ not valid json' },
      { 'en.json': { common: { cancel: 'Old', saveError: 'Kept' } }, 'fr.json': { common: { cancel: 'Ancien' } } }
    )
    expect(() => mergeTolgeeExport(exportDir, localesDir)).toThrow(/Cannot read Tolgee export file "fr\.json"/)
    expect(JSON.parse(readFileSync(join(localesDir, 'en.json'), 'utf8'))).toEqual({ common: { cancel: 'Old', saveError: 'Kept' } })
    expect(JSON.parse(readFileSync(join(localesDir, 'fr.json'), 'utf8'))).toEqual({ common: { cancel: 'Ancien' } })
  })

  test('fails without touching any locale when the export or the existing en.json has an unexpected shape', () => {
    const arrayExport = makeTempDirs({ 'en.json': ['not', 'a', 'message', 'tree'] }, { 'en.json': { common: { cancel: 'Old' } } })
    expect(() => mergeTolgeeExport(arrayExport.exportDir, arrayExport.localesDir)).toThrow(/expected a JSON object/)
    expect(JSON.parse(readFileSync(join(arrayExport.localesDir, 'en.json'), 'utf8'))).toEqual({ common: { cancel: 'Old' } })

    const badLocal = makeTempDirs({ 'en.json': { common: { cancel: 'Cancel' } } }, { 'en.json': ['not', 'a', 'message', 'tree'] })
    expect(() => mergeTolgeeExport(badLocal.exportDir, badLocal.localesDir)).toThrow(/Unexpected existing locale file/)
    expect(JSON.parse(readFileSync(join(badLocal.localesDir, 'en.json'), 'utf8'))).toEqual(['not', 'a', 'message', 'tree'])
  })
})

const KEYS_REMOVED_BY_3085 = [
  'settings.saveError',
  'settings.unsavedChanges.title',
  'settings.unsavedChanges.text',
  'settings.unsavedChanges.discard',
  'settings.unsavedChanges.leaveUnsaved',
  'settings.unsavedChanges.save',
  'topbar.actions.settingsUnsaved',
  'topbar.overflow.settingsUnsaved',
  'torrent.error.invalid_metadata_received_from_swarm',
  'torrent.error.torrent_already_exists_in_session',
  'torrent.error.out_of_memory',
  'torrent.error.a_piece_layer_is_invalid',
  'torrent.error.v1_and_v2_hashes_do_not_describe_the_same_data',
  'torrent.properties.error',
]

function readPath(messages, keyPath) {
  return keyPath.split('.').reduce((node, part) => node?.[part], messages)
}

function deletePath(messages, keyPath) {
  const parts = keyPath.split('.')
  let node = messages
  for (const part of parts.slice(0, -1)) node = node[part]
  delete node[parts[parts.length - 1]]
}

describe('repository English messages', () => {
  test('the 14 keys removed by #3085 are present again in src/locales/en.json', () => {
    for (const keyPath of KEYS_REMOVED_BY_3085) {
      expect(typeof readPath(en, keyPath), keyPath).toBe('string')
      expect(readPath(en, keyPath).length, keyPath).toBeGreaterThan(0)
    }
  })

  test('the 14 keys survive a Tolgee export that does not contain them, while export values still win', () => {
    const exported = structuredClone(en)
    for (const keyPath of KEYS_REMOVED_BY_3085) deletePath(exported, keyPath)

    const merged = mergeEnglishMessages(exported, en)

    for (const keyPath of KEYS_REMOVED_BY_3085) {
      expect(readPath(merged, keyPath), keyPath).toBe(readPath(en, keyPath))
    }
    expect(keysMissingFromExport(exported, en).sort()).toEqual([...KEYS_REMOVED_BY_3085].sort())

    // A key the export does define is taken from the export, never from the repository copy.
    exported.common.cancel = 'Cancel from Tolgee'
    expect(mergeEnglishMessages(exported, en).common.cancel).toBe('Cancel from Tolgee')
    expect(en.common.cancel).not.toBe('Cancel from Tolgee')
  })
})
