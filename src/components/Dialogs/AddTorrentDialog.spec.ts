import { createTestingPinia } from '@pinia/testing'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AddTorrentDialog from './AddTorrentDialog.vue'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { useAddTorrentStore, useVueTorrentStore } from '@/stores'

const LONG_NAME = '[XXXX]No.Alimentes.a.los.Niños.(2025).[AMZN.WEB-DL.1080p.H.264.ES.DD+.2.0][XXX].torrent'

function makeFile(name: string, size: number) {
  return new File([new Uint8Array(size)], name, { type: 'application/x-bittorrent' })
}

describe('AddTorrentDialog.vue file selection', () => {
  let pinia: ReturnType<typeof createTestingPinia>

  beforeEach(() => {
    pinia = createTestingPinia({ stubActions: false })
    // jsdom has no ResizeObserver/visualViewport, which VOverlay needs to position the dialog.
    vi.stubGlobal('visualViewport', { addEventListener: () => {}, removeEventListener: () => {}, width: 1024, height: 768 })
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
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  async function mountWithFiles(files: File[]) {
    const wrapper = mount(AddTorrentDialog, {
      props: { guid: 'test-guid' },
      global: { plugins: [pinia, i18n, vuetify], stubs: { teleport: true } },
      attachTo: document.body,
    })
    useAddTorrentStore().files = files
    await flushPromises()
    return wrapper
  }

  function chips() {
    return Array.from(document.body.querySelectorAll<HTMLElement>('.v-file-input .v-chip'))
  }

  it('shows the full file name instead of the 22 character truncation', async () => {
    await mountWithFiles([makeFile(LONG_NAME, 217600)])

    const [chip] = chips()
    expect(chip.querySelector('.file-chip-name')!.textContent).toBe(LONG_NAME)
    expect(chip.textContent).not.toContain('…')
  })

  it('keeps the file size visible and exposes the full value as a title', async () => {
    await mountWithFiles([makeFile(LONG_NAME, 217600)])

    const [chip] = chips()
    expect(chip.querySelector('.file-chip-size')!.textContent).toBe('\u00a0(217.6 kB)')
    expect(chip.getAttribute('title')).toBe(`${LONG_NAME} (217.6 kB)`)
  })

  it('formats the size with binary units when binary sizes are enabled', async () => {
    await mountWithFiles([makeFile('small.torrent', 512), makeFile('big.torrent', 1536)])
    useVueTorrentStore().useBinarySize = true
    await flushPromises()

    const sizes = chips().map(chip => chip.querySelector('.file-chip-size')!.textContent)
    expect(sizes).toEqual(['\u00a0(512 B)', '\u00a0(1.5 KiB)'])
  })

  it('shows at most two chips and the overflow count for more files', async () => {
    await mountWithFiles([makeFile('a.torrent', 10), makeFile('b.torrent', 20), makeFile('a.torrent', 30), makeFile('d.torrent', 40)])

    expect(chips().map(chip => chip.querySelector('.file-chip-name')!.textContent)).toEqual(['a.torrent', 'b.torrent'])
    expect(document.body.querySelector('.v-file-input')!.textContent).toContain(i18n.global.t('dialogs.add.file_overflow', 2))
  })
})
