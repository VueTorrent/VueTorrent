import { createTestingPinia } from '@pinia/testing'
import { flushPromises, mount, VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import BulkRenameFilesDialog from './BulkRenameFilesDialog.vue'
import HistoryField from '@/components/Core/HistoryField.vue'
import { FilePriority } from '@/constants/qbit'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { useContentStore } from '@/stores'
import { TreeFile, TreeFolder } from '@/types/vuetorrent'

vi.mock('@/services/qbit', () => ({ default: {} }))

let wrapper: VueWrapper | undefined

function buildRoot(names: string[]) {
  const root = new TreeFolder('(root)', '')
  names.forEach((name, index) => root.children.push(new TreeFile({ index, name, size: 1, priority: FilePriority.NORMAL }, name)))
  root.buildCache()
  return root
}

async function renameAll(names: string[], regexp: string, flags: string[], target: string) {
  wrapper = mount(BulkRenameFilesDialog, {
    props: { guid: 'bulk-rename-dialog', hash: 'abc', node: buildRoot(names) },
    global: { plugins: [createTestingPinia(), i18n, vuetify] },
    attachTo: document.body,
  })
  await flushPromises()

  const [regexpField, targetField] = wrapper.findAllComponents(HistoryField)
  regexpField.vm.$emit('update:modelValue', regexp)
  targetField.vm.$emit('update:modelValue', target)
  wrapper.findComponent({ name: 'VSelect' }).vm.$emit('update:modelValue', flags)
  await flushPromises()

  // The first checkbox belongs to the root folder and selects every file
  document.body.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click()
  await flushPromises()

  const label = i18n.global.t('dialogs.bulkRenameFiles.run')
  ;[...document.body.querySelectorAll('button')].find(button => button.textContent?.trim() === label)!.click()
  await flushPromises()

  return useContentStore().renameTorrentFile
}

beforeEach(() => {
  // jsdom has no ResizeObserver/visualViewport, which VOverlay needs to position the dialog.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
  vi.stubGlobal('visualViewport', { addEventListener: () => {}, removeEventListener: () => {}, width: 1024, height: 768 })
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('Dialogs/BulkRenameFilesDialog.vue', () => {
  test.each([[[]], [['g']], [['y']], [['g', 'y']]])('renames every matching file with the flags %j', async flags => {
    const renameTorrentFile = await renameAll(['foo1.txt', 'foo2.txt', 'foo3.txt', 'barfoo.txt'], 'foo', flags, 'baz')

    const renames = vi.mocked(renameTorrentFile).mock.calls.map(([, oldPath, newPath]) => [oldPath, newPath])
    const expected = [
      ['foo1.txt', 'baz1.txt'],
      ['foo2.txt', 'baz2.txt'],
      ['foo3.txt', 'baz3.txt'],
    ]
    // Without the sticky flag, the match doesn't have to start at the beginning of the name
    if (!flags.includes('y')) expected.push(['barfoo.txt', 'barbaz.txt'])

    expect(renames).toEqual(expect.arrayContaining(expected))
    expect(renames).toHaveLength(expected.length)
  })
})
