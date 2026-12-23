import { createPinia, disposePinia, getActivePinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'
import { useExternalIpStore } from './externalIp'

const addresses = vi.hoisted(() => ({
  externalIp: undefined as string | undefined,
  externalIpV6: undefined as string | undefined,
}))

vi.mock('./logs', async () => {
  const { reactive } = await import('vue')
  const logStore = reactive(addresses)
  return { useLogStore: () => logStore }
})

vi.mock('./maindata', () => ({
  useMaindataStore: () => ({ serverState: undefined }),
}))

vi.mock('./vuetorrent', async () => {
  const { defineStore } = await import('pinia')
  const { ref } = await import('vue')
  return { useVueTorrentStore: defineStore('vuetorrent', () => ({ fetchExternalIpInfo: ref(true) })) }
})

const IPV4 = '203.0.113.7'
const IPV6 = '2001:db8::55'

const fetchMock = vi.fn<(url: string, init: { signal: AbortSignal }) => Promise<Response>>()

function reply(city: string, status = 200) {
  return new Response(JSON.stringify({ city, region: 'Region', country: 'CC', org: 'ISP' }), { status })
}

function hangUntilAborted(_: string, { signal }: { signal: AbortSignal }) {
  return new Promise<Response>((_resolve, reject) => signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError'))))
}

function requestedUrls() {
  return fetchMock.mock.calls.map(([url]) => url)
}

async function setAddresses(externalIp?: string, externalIpV6?: string) {
  const { useLogStore } = await import('./logs')
  Object.assign(useLogStore(), { externalIp, externalIpV6 })
  await nextTick()
}

function flush() {
  return new Promise(resolve => setTimeout(resolve))
}

describe('stores/externalIp', () => {
  beforeEach(async () => {
    await setAddresses()
    localStorage.clear()
    setActivePinia(createPinia())
    fetchMock.mockReset()
    fetchMock.mockImplementation(() => Promise.resolve(reply('City')))
    vi.stubGlobal('fetch', fetchMock)
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    disposePinia(getActivePinia()!)
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  test('prefers the IPv4 address', async () => {
    await setAddresses(IPV4, IPV6)
    useExternalIpStore()
    await flush()

    expect(requestedUrls()).toEqual([`https://ipinfo.io/${IPV4}/json`])
  })

  test('looks up an IPv6 address that arrives later when there is no IPv4 one', async () => {
    const store = useExternalIpStore()
    await setAddresses(undefined, IPV6)
    await flush()

    expect(requestedUrls()).toEqual([`https://ipinfo.io/${IPV6}/json`])
    expect(store.geoDetails).toBe('City, Region, CC')
    expect(store.lastFetchedIp).toBe(IPV6)
  })

  test('tries the IPv6 host when the first one is unreachable', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await setAddresses(IPV4)
    const store = useExternalIpStore()
    await flush()

    expect(requestedUrls()).toEqual([`https://ipinfo.io/${IPV4}/json`, `https://v6.ipinfo.io/${IPV4}/json`])
    expect(store.geoDetails).toBe('City, Region, CC')
  })

  test('tries the IPv6 host when the first one does not answer in time', async () => {
    vi.useFakeTimers()
    fetchMock.mockImplementationOnce(hangUntilAborted)
    await setAddresses(IPV4)
    const store = useExternalIpStore()
    await vi.advanceTimersByTimeAsync(4999)
    expect(fetchMock).toHaveBeenCalledOnce()

    await vi.advanceTimersByTimeAsync(1)

    expect(requestedUrls()).toEqual([`https://ipinfo.io/${IPV4}/json`, `https://v6.ipinfo.io/${IPV4}/json`])
    expect(store.geoDetails).toBe('City, Region, CC')
    vi.useRealTimers()
  })

  test.each([
    ['is unreachable', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['returns an HTTP error', () => Promise.resolve(reply('City', 500))],
  ])('drops the previous details when the lookup for a new address %s', async (_, failure) => {
    await setAddresses(IPV4)
    const store = useExternalIpStore()
    await flush()
    fetchMock.mockImplementation(failure)

    await setAddresses(IPV6)
    await flush()

    expect(store.geoDetails).toBeNull()
    expect(store.ispDetails).toBeNull()
    expect(store.lastFetchedIp).toBeUndefined()
  })

  test('keeps cached details on load but drops them when the address disappears', async () => {
    localStorage.setItem('externalIp_geoDetails', 'Cached')
    const store = useExternalIpStore()
    expect(store.geoDetails).toBe('Cached')

    await setAddresses(IPV4)
    await flush()
    await setAddresses()

    expect(store.geoDetails).toBeNull()
    expect(store.lastFetchedIp).toBeUndefined()
  })

  test('neither falls back nor stores anything on an HTTP error', async () => {
    fetchMock.mockResolvedValueOnce(reply('City', 500))
    await setAddresses(IPV4)
    const store = useExternalIpStore()
    await flush()

    expect(fetchMock).toHaveBeenCalledOnce()
    expect(store.geoDetails).toBeNull()
    expect(store.lastFetchedIp).toBeUndefined()
  })

  test('cancels the previous lookup and ignores its late reply', async () => {
    const { promise, resolve } = Promise.withResolvers<Response>()
    fetchMock.mockReturnValueOnce(promise)
    await setAddresses(undefined, IPV6)
    const store = useExternalIpStore()
    await setAddresses(IPV4, IPV6)
    await flush()
    resolve(reply('Stale'))
    await flush()

    expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true)
    expect(store.geoDetails).toBe('City, Region, CC')
    expect(store.lastFetchedIp).toBe(IPV4)
  })

  test('does not fall back when a lookup is cancelled', async () => {
    fetchMock.mockImplementationOnce(hangUntilAborted)
    await setAddresses(IPV4)
    const store = useExternalIpStore()
    store.$reset()
    await flush()

    expect(fetchMock).toHaveBeenCalledOnce()
    expect(console.error).not.toHaveBeenCalled()
  })
})
