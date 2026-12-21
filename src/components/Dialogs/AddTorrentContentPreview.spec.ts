import { flushPromises, mount, VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import AddTorrentContentPreview from './AddTorrentContentPreview.vue'
import FileTree from '@/components/Core/FileTree'
import { UseFileTreeReturn } from '@/composables'
import { FilePriority } from '@/constants/qbit'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { useAddTorrentStore, useDialogStore, useVueTorrentStore } from '@/stores'
import { TorrentMetadata } from '@/types/qbit/models'
import { FileTreeSource } from '@/types/vuetorrent'

interface FilterDialogProps {
  files: () => FileTreeSource[]
  setPriority: (ids: number[], priority: FilePriority) => void | Promise<void>
}

const { fetchMetadata, parseMetadata, addTorrents, toast } = vi.hoisted(() => ({
  fetchMetadata: vi.fn<(source: string) => Promise<TorrentMetadata | undefined>>(),
  parseMetadata: vi.fn<(file: File) => Promise<TorrentMetadata>>(),
  addTorrents: vi.fn<(torrents: File[], urls: string, params?: Record<string, unknown>) => Promise<void>>(),
  toast: { success: vi.fn(), error: vi.fn() },
}))

vi.mock('@/services/qbit', () => ({
  default: { fetchMetadata, parseMetadata, addTorrents },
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

function addAllButton() {
  const label = i18n.global.t('dialogs.preview.add_all')
  return [...document.body.querySelectorAll('button')].find(button => button.textContent?.trim() === label)!
}

async function selectInput(index: number) {
  wrapper.findComponent({ name: 'VSelect' }).vm.$emit('update:modelValue', index)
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

  test('fetches only the first input and shows its files in a FileTree', async () => {
    mountPreview([SOURCE_A, SOURCE_B])
    await flushPromises()

    expect(fetchMetadata).toHaveBeenCalledTimes(1)
    expect(fetchMetadata).toHaveBeenCalledWith(SOURCE_A)
    expect(wrapper.findComponent(FileTree).exists()).toBe(true)
    expect(activeTree().filteredFiles.value.map(file => file.name)).toEqual(metadataA.info.files!.map(file => file.path))
  })

  test('does not show the tree before the metadata is available', async () => {
    fetchMetadata.mockImplementation(() => new Promise(() => {}))
    mountPreview([SOURCE_A])
    await flushPromises()

    expect(wrapper.findComponent(FileTree).exists()).toBe(false)
    expect(addAllButton().disabled).toBe(true)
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

  test('sends the category chosen in the add dialog', async () => {
    mountPreview([SOURCE_A])
    useAddTorrentStore().addTorrentParams.category = 'Movies/Action'
    await flushPromises()

    addAllButton().click()
    await flushPromises()

    expect(addTorrents.mock.calls[0][2]).toMatchObject({ category: 'Movies/Action' })
  })

  test.each(['Movies/', '/Movies', 'a//b', 'a\\b'])('cannot add with the invalid category %j', async category => {
    mountPreview([SOURCE_A])
    useAddTorrentStore().addTorrentParams.category = category
    await flushPromises()

    expect(addAllButton().disabled).toBe(true)
    addAllButton().click()
    await flushPromises()

    expect(addTorrents).not.toHaveBeenCalled()
  })

  test('can add again once the category is fixed', async () => {
    mountPreview([SOURCE_A])
    const addTorrentStore = useAddTorrentStore()
    addTorrentStore.addTorrentParams.category = 'Movies/'
    await flushPromises()
    expect(addAllButton().disabled).toBe(true)

    addTorrentStore.addTorrentParams.category = 'Movies/Action'
    await flushPromises()

    expect(addAllButton().disabled).toBe(false)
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

  test('keeps a separate tree per input and fetches the second one lazily', async () => {
    mountPreview([SOURCE_A, SOURCE_B])
    await flushPromises()
    const firstTree = activeTree()
    await firstTree.setPriority([0], FilePriority.DO_NOT_DOWNLOAD)

    await selectInput(1)
    expect(fetchMetadata).toHaveBeenCalledWith(SOURCE_B)
    expect(activeTree()).not.toBe(firstTree)
    expect(activeTree().filteredFiles.value.map(file => file.name)).toEqual(['Movie/movie.mkv'])

    await selectInput(0)
    expect(activeTree()).toBe(firstTree)
    expect(firstTree.filteredFiles.value[0].priority).toBe(FilePriority.DO_NOT_DOWNLOAD)
    expect(fetchMetadata).toHaveBeenCalledTimes(2)
  })

  test('adds each ready input with its own priorities and a single request per source', async () => {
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
      await selectInput(1)

      addAllButton().click()
      await flushPromises()

      expect(addTorrentStore.files).toEqual([failed, untouched])
    })
  })
})
