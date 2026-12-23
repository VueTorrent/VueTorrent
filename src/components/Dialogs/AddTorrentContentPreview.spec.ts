import { flushPromises, mount, VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import AddTorrentContentPreview from './AddTorrentContentPreview.vue'
import FileTree from '@/components/Core/FileTree'
import { UseFileTreeReturn } from '@/composables'
import { FilePriority } from '@/constants/qbit'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { useAddTorrentStore, useAppStore, useDialogStore, useVueTorrentStore } from '@/stores'
import { TorrentMetadata } from '@/types/qbit/models'
import { FileTreeSource } from '@/types/vuetorrent'

interface FilterDialogProps {
  files: () => FileTreeSource[]
  setPriority: (ids: number[], priority: FilePriority) => void | Promise<void>
}

const { fetchMetadata, cancelFetchMetadata, parseMetadata, addTorrents, toast } = vi.hoisted(() => ({
  fetchMetadata: vi.fn<(source: string) => Promise<TorrentMetadata | undefined>>(),
  cancelFetchMetadata: vi.fn<(source: string) => Promise<void>>(),
  parseMetadata: vi.fn<(file: File) => Promise<TorrentMetadata>>(),
  addTorrents: vi.fn<(torrents: File[], urls: string, params?: Record<string, unknown>) => Promise<void>>(),
  toast: { success: vi.fn(), error: vi.fn() },
}))

vi.mock('@/services/qbit', () => ({
  default: { fetchMetadata, cancelFetchMetadata, parseMetadata, addTorrents },
}))

vi.mock('vue3-toastify', () => ({ toast }))

const SOURCE_A = 'magnet:?xt=urn:btih:' + 'a'.repeat(40)
const SOURCE_B = 'magnet:?xt=urn:btih:' + 'b'.repeat(40)

const metadataA: TorrentMetadata = {
  info: {
    name: 'Show',
    files: [
      { path: 'Show/ep1.mkv', length: 100 },
      { path: 'Show/ep2.mkv', length: 200 },
      { path: 'Show/extras/readme.txt', length: 1 },
    ],
  },
}

const metadataB: TorrentMetadata = {
  info: { name: 'Movie', files: [{ path: 'Movie/movie.mkv', length: 5000 }] },
}

let wrapper: VueWrapper

function mountPreview(sources: string[], files: File[] = []) {
  wrapper = mount(AddTorrentContentPreview, {
    props: { guid: 'preview-guid', sources, files },
    global: { plugins: [i18n, vuetify] },
    attachTo: document.body,
  })
  return wrapper
}

function activeTree() {
  return wrapper.findComponent(FileTree).props('tree') as UseFileTreeReturn
}

function button(key: string) {
  const label = i18n.global.t(key)
  return [...document.body.querySelectorAll('button')].find(button => button.textContent?.trim() === label)!
}

function addAllButton() {
  return button('dialogs.preview.add_all')
}

function addOneButton() {
  return button('dialogs.preview.add_one')
}

function inputSelect() {
  return wrapper.findAllComponents({ name: 'VSelect' }).find(select => select.classes('preview-select'))!
}

function inputItems() {
  return inputSelect().props('items') as { title: string; value: number }[]
}

async function selectInput(index: number) {
  inputSelect().vm.$emit('update:modelValue', inputItems()[index].value)
  await flushPromises()
}

describe('AddTorrentContentPreview.vue', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    fetchMetadata.mockReset()
    parseMetadata.mockReset()
    addTorrents.mockReset()
    Object.values(toast).forEach(fn => fn.mockReset())
    addTorrents.mockResolvedValue()
    cancelFetchMetadata.mockReset()
    cancelFetchMetadata.mockResolvedValue()
    fetchMetadata.mockImplementation(source => Promise.resolve(source === SOURCE_A ? metadataA : metadataB))
    // jsdom has no ResizeObserver/visualViewport, which VOverlay/FileTree need.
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
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  test('fetches every input at once and shows the files of the first one in a FileTree', async () => {
    mountPreview([SOURCE_A, SOURCE_B])
    await flushPromises()

    expect(fetchMetadata.mock.calls).toEqual([[SOURCE_A], [SOURCE_B]])
    expect(wrapper.findComponent(FileTree).exists()).toBe(true)
    expect(activeTree().filteredFiles.value.map(file => file.name)).toEqual(metadataA.info.files!.map(file => file.path))
  })

  test('does not show the tree before the metadata is available', async () => {
    fetchMetadata.mockImplementation(() => new Promise(() => {}))
    mountPreview([SOURCE_A])
    await flushPromises()

    expect(wrapper.findComponent(FileTree).exists()).toBe(false)
  })

  test('adds an input whose metadata failed, without priorities', async () => {
    fetchMetadata.mockRejectedValue(new Error('nope'))
    mountPreview([SOURCE_A])
    await flushPromises()

    addAllButton().click()
    await flushPromises()

    expect(addTorrents).toHaveBeenCalledWith([], SOURCE_A, expect.not.objectContaining({ filePriorities: expect.anything() }))
  })

  test('waits for the request in flight before adding, and cancels the lookup', async () => {
    let resolve!: (value: undefined) => void
    fetchMetadata.mockImplementation(() => new Promise(r => (resolve = r)))
    mountPreview([SOURCE_A])
    useAppStore().webApiVersion = '2.17.0'
    await flushPromises()

    addOneButton().click()
    await flushPromises()
    expect(addTorrents).not.toHaveBeenCalled()

    resolve(undefined)
    await flushPromises()

    expect(addTorrents).toHaveBeenCalledTimes(1)
    expect(cancelFetchMetadata).toHaveBeenCalledWith(SOURCE_A)
  })

  test.each([
    ['2.17.0', 1],
    ['2.16.2', 0],
  ])('cancels the lookups of the inputs left on close with WebAPI %s', async (version, calls) => {
    mountPreview([SOURCE_A])
    useAppStore().webApiVersion = version
    await flushPromises()

    wrapper.unmount()
    await flushPromises()

    expect(cancelFetchMetadata).toHaveBeenCalledTimes(calls)
  })

  test('shows the reason of a failed fetch and lets it be retried', async () => {
    fetchMetadata.mockRejectedValueOnce(new Error('tracker exploded'))
    mountPreview([SOURCE_A])
    await flushPromises()
    expect(document.body.textContent).toContain('tracker exploded')

    button('dialogs.preview.retry').click()
    await flushPromises()

    expect(wrapper.findComponent(FileTree).exists()).toBe(true)
  })

  test('adds one input and moves on to the next one', async () => {
    const addTorrentStore = useAddTorrentStore()
    addTorrentStore.urls = [SOURCE_A, SOURCE_A, SOURCE_B].join('\n')
    mountPreview([SOURCE_A, SOURCE_A, SOURCE_B])
    await flushPromises()

    addOneButton().click()
    await flushPromises()

    expect(addTorrents).toHaveBeenCalledTimes(1)
    expect(inputItems()).toHaveLength(2)
    expect(addTorrentStore.urls).toBe([SOURCE_A, SOURCE_B].join('\n'))
  })

  test('keeps the options of each input apart, starting from those of the Add dialog', async () => {
    useAddTorrentStore().addTorrentParams.category = 'A'
    mountPreview([SOURCE_A, SOURCE_B])
    await flushPromises()
    const rename = wrapper.findAllComponents({ name: 'VTextField' }).find(field => field.props('label') === i18n.global.t('dialogs.add.rename'))!
    rename.vm.$emit('update:modelValue', 'Renamed')
    await flushPromises()

    addAllButton().click()
    await flushPromises()

    expect(addTorrents.mock.calls.map(call => [call[2]?.category, call[2]?.rename])).toEqual([
      ['A', 'Renamed'],
      ['A', undefined],
    ])
  })

  test('adds the inputs one at a time', async () => {
    addTorrents.mockImplementation(() => new Promise(() => {}))
    mountPreview([SOURCE_A, SOURCE_B])
    await flushPromises()

    addAllButton().click()
    await flushPromises()

    expect(addTorrents).toHaveBeenCalledTimes(1)
  })

  test('locks the options, the content and Retry while adding', async () => {
    let reject!: (error: Error) => void
    addTorrents.mockImplementation(() => new Promise((_, r) => (reject = r)))
    fetchMetadata.mockRejectedValue(new Error('nope'))
    mountPreview([SOURCE_A])
    await flushPromises()
    function panes() {
      return [...document.body.querySelectorAll('.preview-options, .preview-content')].map(pane => pane.hasAttribute('inert'))
    }

    addAllButton().click()
    await flushPromises()

    expect(panes()).toEqual([true, true])
    expect(button('dialogs.preview.retry').disabled).toBe(true)

    reject(new Error('refused'))
    await flushPromises()

    expect(panes()).toEqual([false, false])
    expect(button('dialogs.preview.retry').disabled).toBe(false)
  })

  test('stops polling an input once it is removed', async () => {
    let resolve!: () => void
    addTorrents.mockImplementation(() => new Promise<void>(r => (resolve = r)))
    fetchMetadata.mockRejectedValueOnce(new Error('nope')).mockResolvedValue(undefined)
    mountPreview([SOURCE_A])
    await flushPromises()
    addOneButton().click()
    await flushPromises()

    vi.useFakeTimers()
    // The button is disabled while adding, so the poll is started behind its back.
    const retry = wrapper.findAllComponents({ name: 'VBtn' }).find(btn => btn.props('text') === i18n.global.t('dialogs.preview.retry'))!
    retry.vm.$emit('click')
    await vi.advanceTimersByTimeAsync(1000)
    expect(fetchMetadata.mock.calls.length).toBeGreaterThan(1)

    resolve()
    await vi.advanceTimersByTimeAsync(0)
    fetchMetadata.mockClear()
    await vi.advanceTimersByTimeAsync(5000)

    expect(fetchMetadata).not.toHaveBeenCalled()
    vi.useRealTimers()
  })

  test('hides the tree and shows an error when the metadata cannot be fetched', async () => {
    fetchMetadata.mockRejectedValue(new Error('nope'))
    mountPreview([SOURCE_A])
    await flushPromises()

    expect(wrapper.findComponent(FileTree).exists()).toBe(false)
    expect(document.body.textContent).toContain(i18n.global.t('dialogs.preview.error'))
  })

  test('does not send any priorities when they were left unchanged', async () => {
    mountPreview([SOURCE_A])
    await flushPromises()

    addAllButton().click()
    await flushPromises()

    expect(addTorrents).toHaveBeenCalledTimes(1)
    expect(addTorrents.mock.calls[0][1]).toBe(SOURCE_A)
    expect(addTorrents.mock.calls[0][2]).not.toHaveProperty('filePriorities')
  })

  test('sends the priorities chosen in the tree, in file index order', async () => {
    mountPreview([SOURCE_A])
    await flushPromises()

    await activeTree().setPriority([1], FilePriority.DO_NOT_DOWNLOAD)
    await activeTree().setPriority([2], FilePriority.MAXIMAL)
    await flushPromises()

    addAllButton().click()
    await flushPromises()

    expect(addTorrents.mock.calls[0][2]).toMatchObject({ filePriorities: `${FilePriority.NORMAL},${FilePriority.DO_NOT_DOWNLOAD},${FilePriority.MAXIMAL}` })
  })

  test('toggling a folder node updates all of its files', async () => {
    mountPreview([SOURCE_A])
    await flushPromises()

    const tree = activeTree()
    tree.expandAll()
    await flushPromises()
    await tree.toggleSelection(tree.flatTree.value.find(node => node.fullName === 'Show/extras')!)
    await flushPromises()

    addAllButton().click()
    await flushPromises()

    expect(addTorrents.mock.calls[0][2]).toMatchObject({ filePriorities: `${FilePriority.NORMAL},${FilePriority.NORMAL},${FilePriority.DO_NOT_DOWNLOAD}` })
  })

  test('keeps a separate tree per input', async () => {
    mountPreview([SOURCE_A, SOURCE_B])
    await flushPromises()
    const firstTree = activeTree()
    await firstTree.setPriority([0], FilePriority.DO_NOT_DOWNLOAD)

    await selectInput(1)
    expect(activeTree()).not.toBe(firstTree)
    expect(activeTree().filteredFiles.value.map(file => file.name)).toEqual(['Movie/movie.mkv'])

    await selectInput(0)
    expect(activeTree()).toBe(firstTree)
    expect(firstTree.filteredFiles.value[0].priority).toBe(FilePriority.DO_NOT_DOWNLOAD)
    expect(fetchMetadata).toHaveBeenCalledTimes(2)
  })

  test('adds each input with its own priorities and a single request per source', async () => {
    mountPreview([SOURCE_A, SOURCE_B])
    await flushPromises()
    await activeTree().setPriority([0], FilePriority.DO_NOT_DOWNLOAD)
    await selectInput(1)

    addAllButton().click()
    await flushPromises()

    expect(addTorrents).toHaveBeenCalledTimes(2)
    const bySource = Object.fromEntries(addTorrents.mock.calls.map(call => [call[1], call[2]?.filePriorities]))
    expect(bySource[SOURCE_A]).toBe(`${FilePriority.DO_NOT_DOWNLOAD},${FilePriority.NORMAL},${FilePriority.NORMAL}`)
    expect(bySource[SOURCE_B]).toBeUndefined()
  })

  test.each([
    [true, true],
    [false, false],
  ])('expands the tree after loading when the expandContent preference is %s', async (expandContent, expanded) => {
    mountPreview([SOURCE_A])
    // The store only exists inside a component, and the fetch is still pending right after mounting.
    useVueTorrentStore().expandContent = expandContent
    await flushPromises()

    expect(activeTree().openedItems.value.has('Show')).toBe(expanded)
  })

  test('starts with the priorities sent by the server and sends them back once changed', async () => {
    fetchMetadata.mockResolvedValue({
      info: {
        name: 'Show',
        files: [
          { path: 'Show/ep1.mkv', length: 100, priority: FilePriority.DO_NOT_DOWNLOAD },
          { path: 'Show/ep2.mkv', length: 200 },
        ],
      },
    })
    mountPreview([SOURCE_A])
    await flushPromises()

    expect(activeTree().filteredFiles.value.map(file => file.priority)).toEqual([FilePriority.DO_NOT_DOWNLOAD, FilePriority.NORMAL])

    await activeTree().setPriority([1], FilePriority.MAXIMAL)
    addAllButton().click()
    await flushPromises()

    expect(addTorrents.mock.calls[0][2]).toMatchObject({ filePriorities: `${FilePriority.DO_NOT_DOWNLOAD},${FilePriority.MAXIMAL}` })
  })

  describe('bulk select', () => {
    async function openFilterDialog() {
      const createDialog = vi.spyOn(useDialogStore(), 'createDialog').mockReturnValue('dialog-guid')
      mountPreview([SOURCE_A])
      await flushPromises()

      await wrapper.findComponent(FileTree).find('button:has(.mdi-select-multiple)').trigger('click')
      expect(createDialog).toHaveBeenCalledTimes(1)
      return createDialog.mock.calls[0][1] as unknown as FilterDialogProps
    }

    test('opens the filter dialog for the files of the active input', async () => {
      const dialogProps = await openFilterDialog()

      expect(dialogProps.files().map(file => file.name)).toEqual(metadataA.info.files!.map(file => file.path))
    })

    test('hands the dialog a live view of the files', async () => {
      const dialogProps = await openFilterDialog()

      await activeTree().setPriority([0], FilePriority.HIGH)

      expect(dialogProps.files()[0].priority).toBe(FilePriority.HIGH)
    })

    test('applies the priorities chosen in the dialog to the tree and to the add request', async () => {
      const dialogProps = await openFilterDialog()

      await dialogProps.setPriority([1, 2], FilePriority.DO_NOT_DOWNLOAD)
      await flushPromises()
      expect(activeTree().filteredFiles.value.map(file => file.priority)).toEqual([FilePriority.NORMAL, FilePriority.DO_NOT_DOWNLOAD, FilePriority.DO_NOT_DOWNLOAD])

      addAllButton().click()
      await flushPromises()

      expect(addTorrents.mock.calls[0][2]).toMatchObject({ filePriorities: `${FilePriority.NORMAL},${FilePriority.DO_NOT_DOWNLOAD},${FilePriority.DO_NOT_DOWNLOAD}` })
    })
  })

  describe('local .torrent files', () => {
    const HASH_V1 = '1'.repeat(40)

    const fileMetadata: TorrentMetadata = {
      infohash_v1: HASH_V1,
      infohash_v2: '',
      info: {
        name: 'Sample',
        files: [
          { path: 'Sample/ep1.mkv', length: 100 },
          { path: 'Sample/ep2.mkv', length: 200 },
        ],
      },
    }

    function torrentFile(name: string) {
      return new File(['d4:infod4:name1:aee'], name, { type: 'application/x-bittorrent' })
    }

    beforeEach(() => {
      parseMetadata.mockResolvedValue(fileMetadata)
    })

    test('parses the file without fetching it as a link, and shows its files in the tree', async () => {
      mountPreview([], [torrentFile('sample.torrent')])
      await flushPromises()

      expect(parseMetadata).toHaveBeenCalledTimes(1)
      expect(parseMetadata.mock.calls[0][0].name).toBe('sample.torrent')
      expect(fetchMetadata).not.toHaveBeenCalled()
      expect(activeTree().filteredFiles.value.map(file => file.name)).toEqual(['Sample/ep1.mkv', 'Sample/ep2.mkv'])
    })

    test('adds the file by its infohash with the chosen priorities, never as an upload', async () => {
      mountPreview([], [torrentFile('sample.torrent')])
      await flushPromises()
      await activeTree().setPriority([1], FilePriority.DO_NOT_DOWNLOAD)

      addAllButton().click()
      await flushPromises()

      expect(addTorrents).toHaveBeenCalledTimes(1)
      expect(addTorrents.mock.calls[0][0]).toEqual([])
      expect(addTorrents.mock.calls[0][1]).toBe(HASH_V1)
      expect(addTorrents.mock.calls[0][2]).toMatchObject({ filePriorities: `${FilePriority.NORMAL},${FilePriority.DO_NOT_DOWNLOAD}` })
      expect(toast.success).toHaveBeenCalled()
    })

    test('uploads the file when its priorities were left unchanged', async () => {
      mountPreview([], [torrentFile('sample.torrent')])
      await flushPromises()

      addAllButton().click()
      await flushPromises()

      expect(addTorrents).toHaveBeenCalledTimes(1)
      const [uploaded, urls, params] = addTorrents.mock.calls[0]
      expect(uploaded.map(f => f.name)).toEqual(['sample.torrent'])
      expect(urls).toBe('')
      expect(params).not.toHaveProperty('filePriorities')
    })

    test('reports a failure, without uploading, when the server lost the parsed metadata of a file with changed priorities', async () => {
      const file = torrentFile('sample.torrent')
      addTorrents.mockRejectedValue(new Error('metadata is gone'))
      const addTorrentStore = useAddTorrentStore()
      addTorrentStore.files = [file]
      mountPreview([], [file])
      await flushPromises()
      await activeTree().setPriority([0], FilePriority.DO_NOT_DOWNLOAD)

      addAllButton().click()
      await flushPromises()

      expect(addTorrents).toHaveBeenCalledTimes(1)
      expect(addTorrents.mock.calls[0][0]).toEqual([])
      expect(toast.error).toHaveBeenCalledTimes(1)
      expect(toast.error.mock.calls[0][1]).toEqual({ autoClose: false })
      const content = mount({ render: toast.error.mock.calls[0][0] })
      expect(content.text()).toContain(i18n.global.t('dialogs.preview.add_error_priorities', { name: 'Sample', reason: 'metadata is gone' }))
      expect(addTorrentStore.files).toEqual([file])
    })

    test('removes only the added files from the Add dialog', async () => {
      const added = torrentFile('added.torrent')
      const failed = torrentFile('failed.torrent')
      const untouched = torrentFile('untouched.torrent')
      const addTorrentStore = useAddTorrentStore()
      addTorrentStore.files = [added, failed, untouched]
      parseMetadata.mockImplementation(file => Promise.resolve({ ...fileMetadata, infohash_v1: file.name === 'added.torrent' ? HASH_V1 : '3'.repeat(40) }))
      addTorrents.mockImplementation(files => (files[0].name === 'added.torrent' ? Promise.resolve() : Promise.reject(new Error('nope'))))
      mountPreview([], [added, failed])
      await flushPromises()

      addAllButton().click()
      await flushPromises()

      expect(addTorrentStore.files).toEqual([failed, untouched])
    })
  })
})
