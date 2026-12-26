import { mount, VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'
import ServerPathField from './ServerPathField.vue'
import ServerPathFieldInput from './ServerPathFieldInput.vue'
import { DirectoryContentMode } from '@/constants/qbit'
import { HistoryKey, PathSelectionMode } from '@/constants/vuetorrent'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { useAppStore, useHistoryStore } from '@/stores'

const { getDirectoryContent } = vi.hoisted(() => ({
  getDirectoryContent: vi.fn<(dirPath: string, mode?: DirectoryContentMode, withMetadata?: boolean) => Promise<string[] | null>>(),
}))

vi.mock('@/services/qbit', () => ({
  default: { getDirectoryContent },
}))

let wrapper: VueWrapper<InstanceType<typeof ServerPathField>>

function mountField(mode: PathSelectionMode = PathSelectionMode.DIRECTORY, modelValue: string | undefined = '') {
  wrapper = mount(ServerPathField, {
    props: {
      title: 'Path',
      historyKey: HistoryKey.TORRENT_PATH,
      mode,
      modelValue,
      'onUpdate:modelValue': (v: string | undefined) => wrapper.setProps({ modelValue: v }),
    },
    global: { plugins: [i18n, vuetify] },
    attachTo: document.body,
  })
  return wrapper
}

function textInput() {
  // v-combobox renders a hidden <input> before the real text <input>.
  return wrapper.find<HTMLInputElement>('input[role="combobox"]')
}

function listItemTexts() {
  return [...document.body.querySelectorAll('.v-list-item')].map(el => el.textContent?.trim())
}

describe('ServerPathField.vue', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useAppStore().version = '5.0.0'
    getDirectoryContent.mockReset()
    vi.useFakeTimers()
    // jsdom has no ResizeObserver/visualViewport, which VOverlay/VMenu needs to position the dropdown.
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    )
    vi.stubGlobal('visualViewport', {
      addEventListener: () => {},
      removeEventListener: () => {},
      width: 1024,
      height: 768,
    })
  })

  afterEach(() => {
    wrapper?.unmount()
    vi.useRealTimers()
  })

  test('typing synchronously filters the rendered list without waiting for the debounced fetch', async () => {
    useHistoryStore().pushValueToHistory(HistoryKey.TORRENT_PATH, '/home/user')
    useHistoryStore().pushValueToHistory(HistoryKey.TORRENT_PATH, '/var/log')

    mountField()
    textInput().element.focus()
    await textInput().setValue('/home/us')
    await nextTick()

    const texts = listItemTexts()
    expect(texts).toContain('/home/user')
    expect(texts).not.toContain('/var/log')
  })

  test('hides the previous listing while the typed folder is not fetched yet', async () => {
    getDirectoryContent.mockResolvedValueOnce(['/home/user']).mockResolvedValueOnce(['/home/user/docs'])

    mountField()
    textInput().element.focus()
    await textInput().setValue('/home/')
    await vi.advanceTimersByTimeAsync(500)
    await textInput().setValue('/home/user/')
    await nextTick()
    expect(listItemTexts()).not.toContain('/home/user')

    await vi.advanceTimersByTimeAsync(500)
    await nextTick()
    expect(listItemTexts()).toContain('/home/user/docs')
  })

  test('directories sort before files for a mixed result set', async () => {
    getDirectoryContent.mockResolvedValueOnce(['/home/zzz-dir']).mockResolvedValueOnce(['/home/aaa-file.txt'])

    mountField(PathSelectionMode.FILE)
    textInput().element.focus()
    await textInput().setValue('/home/')
    await vi.advanceTimersByTimeAsync(500)
    await nextTick()

    const texts = listItemTexts()
    expect(texts.indexOf('/home/zzz-dir')).toBeLessThan(texts.indexOf('/home/aaa-file.txt'))
  })

  test('history items nest right below the server directory they belong to, with server files last', async () => {
    useHistoryStore().pushValueToHistory(HistoryKey.TORRENT_PATH, '/storage/item.txt')
    useHistoryStore().pushValueToHistory(HistoryKey.TORRENT_PATH, '/test/a.txt')
    useHistoryStore().pushValueToHistory(HistoryKey.TORRENT_PATH, '/test/test')
    getDirectoryContent.mockResolvedValueOnce(['/storage', '/test']).mockResolvedValueOnce(['/item.txt'])

    mountField(PathSelectionMode.FILE)
    textInput().element.focus()
    await textInput().setValue('/')
    await vi.advanceTimersByTimeAsync(500)
    await nextTick()

    expect(listItemTexts()).toEqual(['/storage', '/storage/item.txt', '/test', '/test/a.txt', '/test/test', '/item.txt'])
  })

  test('clicking a directory suggestion appends a trailing separator and keeps the menu open', async () => {
    getDirectoryContent.mockResolvedValueOnce(['/home/user'])

    mountField(PathSelectionMode.DIRECTORY)
    textInput().element.focus()
    await textInput().setValue('/home/')
    await vi.advanceTimersByTimeAsync(500)
    await nextTick()

    const item = [...document.body.querySelectorAll('.v-list-item')].find(el => el.textContent?.trim() === '/home/user')
    expect(item).toBeTruthy()
    item!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await nextTick()

    expect(wrapper.props('modelValue')).toBe('/home/user/')
    expect(document.body.querySelector('.v-overlay--active')).toBeTruthy()
  })

  test('selecting a directory suggestion fetches its content immediately, without waiting for the debounce', async () => {
    getDirectoryContent.mockResolvedValueOnce(['/home/user'])
    getDirectoryContent.mockResolvedValueOnce(['/home/user/docs'])

    mountField(PathSelectionMode.DIRECTORY)
    textInput().element.focus()
    await textInput().setValue('/home/')
    await vi.advanceTimersByTimeAsync(500)
    await nextTick()

    const item = [...document.body.querySelectorAll('.v-list-item')].find(el => el.textContent?.trim() === '/home/user')
    item!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    // deliberately not advancing fake timers here -- selection must not wait for the debounce
    await nextTick()
    await nextTick()
    await nextTick()

    expect(getDirectoryContent).toHaveBeenCalledTimes(2)
    expect(listItemTexts()).toContain('/home/user/docs')
  })

  test('Enter on unchanged text still appends a trailing separator for a known directory', async () => {
    getDirectoryContent.mockResolvedValueOnce(['/home/user'])

    mountField(PathSelectionMode.DIRECTORY, '')
    textInput().element.focus()
    await textInput().setValue('/home/user')
    await vi.advanceTimersByTimeAsync(500)
    await nextTick()

    await textInput().trigger('keydown.enter')
    await nextTick()

    expect(wrapper.props('modelValue')).toBe('/home/user/')
  })

  test('does not fetch merely from being mounted with a pre-filled value', async () => {
    mountField(PathSelectionMode.DIRECTORY, '/home/user')
    await nextTick()

    expect(getDirectoryContent).not.toHaveBeenCalled()
  })

  test('focusing a pre-filled field (e.g. loaded from the backend) fetches and shows its suggestions', async () => {
    getDirectoryContent.mockResolvedValueOnce(['/home/user', '/home/admin'])

    mountField(PathSelectionMode.DIRECTORY, '/home/user')
    textInput().element.focus()
    // deliberately not advancing fake timers -- focus must not wait for the debounce
    await nextTick()
    await nextTick()
    await nextTick()

    expect(getDirectoryContent).toHaveBeenCalledWith('/home/', DirectoryContentMode.ONLY_DIRECTORIES)
    // only `/home/user` matches the filter against the current (unchanged) text -- same as
    // if it had been typed out character by character; `/home/admin` is correctly excluded.
    expect(listItemTexts()).toContain('/home/user')
  })

  test('menu opens on focus', async () => {
    mountField(PathSelectionMode.DIRECTORY, '')
    textInput().element.focus()
    await nextTick()

    expect(document.body.querySelector('.v-overlay--active')).toBeTruthy()
  })

  test('menu opens on focus when history items exist even with empty text', async () => {
    useHistoryStore().pushValueToHistory(HistoryKey.TORRENT_PATH, '/home/user')

    mountField(PathSelectionMode.DIRECTORY, '')
    textInput().element.focus()
    await nextTick()

    expect(document.body.querySelector('.v-overlay--active')).toBeTruthy()
  })

  test('losing focus closes the menu', async () => {
    // Vuetify's own blur handling compares `performance.now()` against a mousedown timestamp
    // to decide whether to re-affirm focus; under fake timers that comparison never behaves
    // like real elapsed time, so this test needs real ones.
    vi.useRealTimers()

    useHistoryStore().pushValueToHistory(HistoryKey.TORRENT_PATH, '/home/user')

    mountField(PathSelectionMode.DIRECTORY, '')
    textInput().element.focus()
    await nextTick()
    expect(document.body.querySelector('.v-overlay--active')).toBeTruthy()

    textInput().element.blur()
    await nextTick()

    expect(document.body.querySelector('.v-overlay--active')).toBeFalsy()
  })

  test('closeMenu() keeps the menu closed when the value is rewritten, until the user interacts with the field', async () => {
    useHistoryStore().pushValueToHistory(HistoryKey.TORRENT_PATH, '/home/user')

    mountField(PathSelectionMode.DIRECTORY, '/home/user/a.txt')
    textInput().element.focus()
    await nextTick()
    expect(document.body.querySelector('.v-overlay--active')).toBeTruthy()

    wrapper.findComponent(ServerPathFieldInput).vm.closeMenu()
    await wrapper.setProps({ modelValue: '/home/user/' }) // e.g. a parent normalising the picked path
    await nextTick()
    expect(document.body.querySelector('.v-overlay--active')).toBeFalsy()

    textInput().element.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }))
    await wrapper.setProps({ modelValue: '/home/user/b' })
    await nextTick()
    expect(document.body.querySelector('.v-overlay--active')).toBeTruthy()
  })
})
