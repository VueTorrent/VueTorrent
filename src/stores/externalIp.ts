import { useStorage, whenever } from '@vueuse/core'
import { acceptHMRUpdate, defineStore, storeToRefs } from 'pinia'
import { computed, watch } from 'vue'
import { useLogStore } from './logs'
import { useMaindataStore } from './maindata'
import { useVueTorrentStore } from './vuetorrent'

// The second host is only reachable over IPv6.
const LOOKUP_HOSTS = ['ipinfo.io', 'v6.ipinfo.io']
const LOOKUP_TIMEOUT_MS = 5000

// Only falls back when a host cannot be reached, as HTTP error statuses do not reject.
async function requestIpInfo(ip: string, signal: AbortSignal) {
  let lastError: unknown

  for (const host of LOOKUP_HOSTS) {
    const attempt = new AbortController()
    signal.addEventListener('abort', () => attempt.abort(), { once: true })
    const timeout = setTimeout(() => attempt.abort(), LOOKUP_TIMEOUT_MS)

    try {
      return await fetch(`https://${host}/${ip}/json`, { signal: attempt.signal })
    } catch (error) {
      if (signal.aborted) throw error
      lastError = error
    } finally {
      clearTimeout(timeout)
    }
  }

  throw lastError
}

export const useExternalIpStore = defineStore('externalIP', () => {
  const logStore = useLogStore()
  const maindataStore = useMaindataStore()
  const vueTorrentStore = useVueTorrentStore()
  const { fetchExternalIpInfo } = storeToRefs(vueTorrentStore)

  const externalIp = computed(() => {
    return maindataStore.serverState?.last_external_address_v4 || logStore.externalIp
  })

  const externalIpV6 = computed(() => {
    return maindataStore.serverState?.last_external_address_v6 || logStore.externalIpV6
  })

  const lookupIp = computed(() => externalIp.value || externalIpV6.value)

  const geoDetails = useStorage<string | null>('externalIp_geoDetails', null)
  const ispDetails = useStorage<string | null>('externalIp_ispDetails', null)
  const lastFetchedIp = useStorage<string | undefined>('externalIp_lastFetchedIp', undefined)

  let pendingLookup: AbortController | undefined

  function clearDetails() {
    geoDetails.value = null
    ispDetails.value = null
    lastFetchedIp.value = undefined
  }

  async function fetchGeoAndIspDetails() {
    pendingLookup?.abort()

    if (!fetchExternalIpInfo.value) return

    const ip = lookupIp.value
    if (ip && (ip !== lastFetchedIp.value || !geoDetails.value || !ispDetails.value)) {
      const { signal } = (pendingLookup = new AbortController())
      if (ip !== lastFetchedIp.value) clearDetails()

      try {
        const response = await requestIpInfo(ip, signal)
        if (!response.ok) throw new Error(`HTTP ${response.status}`)

        const data = await response.json()
        if (signal.aborted) return

        geoDetails.value = `${data.city}, ${data.region}, ${data.country}`
        ispDetails.value = data.org
        lastFetchedIp.value = ip
      } catch (error) {
        if (signal.aborted) return
        console.error('Error fetching geo & ISP details:', error)
      }
    }
  }

  // Not done on load, where the address is still unknown and the cache must survive.
  watch(lookupIp, ip => {
    if (!ip) clearDetails()
    void fetchGeoAndIspDetails()
  })
  whenever(fetchExternalIpInfo, fetchGeoAndIspDetails)
  void fetchGeoAndIspDetails()

  return {
    externalIp,
    externalIpV6,
    geoDetails,
    ispDetails,
    lastFetchedIp,
    $reset: () => {
      pendingLookup?.abort()
      clearDetails()
    },
  }
})

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useExternalIpStore, import.meta.hot))
}
