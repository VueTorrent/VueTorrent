import { flushPromises, mount, VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import AddTorrentContentPreview from './AddTorrentContentPreview.vue'
import FileTree from '@/components/Core/FileTree'
import { UseFileTreeReturn } from '@/composables'
import { FilePriority } from '@/constants/qbit'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { useDialogStore, useVueTorrentStore } from '@/stores'
import { TorrentMetadata } from '@/types/qbit/models'
import { FileTreeSource } from '@/types/vuetorrent'

interface FilterDialogProps {
  files: () => FileTreeSource[]
  setPriority: (ids: number[], priority: FilePriority) => void | Promise<void>
}

const { fetchMetadata, addTorrents } = vi.hoisted(() => ({
  fetchMetadata: vi.fn<(source: string) => Promise<TorrentMetadata | undefined>>(),
  addTorrents: vi.fn<(torrents: File[], urls: string, params?: Record<string, unknown>) => Promise<void>>(),
}))

vi.mock('@/services/qbit', () => ({
  default: { fetchMetadata, addTorrents },
}))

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

function mountPreview(sources: string[]) {
  wrapper = mount(AddTorrentContentPreview, {
    props: { guid: 'preview-guid', sources },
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
    addTorrents.mockReset()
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

  test('adds every file with the normal priority by default', async () => {
    mountPreview([SOURCE_A])
    await flushPromises()

    addAllButton().click()
    await flushPromises()

    expect(addTorrents).toHaveBeenCalledTimes(1)
    expect(addTorrents.mock.calls[0][1]).toBe(SOURCE_A)
    expect(addTorrents.mock.calls[0][2]).toMatchObject({ filePriorities: `${FilePriority.NORMAL},${FilePriority.NORMAL},${FilePriority.NORMAL}` })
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
    expect(bySource[SOURCE_B]).toBe(`${FilePriority.NORMAL}`)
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

  test('starts with the priorities sent by the server and adds them back', async () => {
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

    addAllButton().click()
    await flushPromises()

    expect(addTorrents.mock.calls[0][2]).toMatchObject({ filePriorities: `${FilePriority.DO_NOT_DOWNLOAD},${FilePriority.NORMAL}` })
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
})
