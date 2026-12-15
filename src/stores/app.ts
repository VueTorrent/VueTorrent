import { acceptHMRUpdate, defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { compareVersions } from '@/helpers'
import qbit from '@/services/qbit'
import { BuildInfo } from '@/types/qbit/models'

export const useAppStore = defineStore('app', () => {
  const isAuthenticated = ref(false)
  const version = ref('0.0.0')
  const webApiVersion = ref('0.0.0')
  const buildInfo = ref<BuildInfo>()

  const usesQbit5 = computed(() => isFeatureAvailable('5'))
  const usesQbit52 = computed(() => compareVersions(version.value, '5.2.0') >= 0)
  const usesLibtorrent1 = computed(() => compareVersions(buildInfo.value?.libtorrent ?? '0', '2') < 0)
  const usesLibtorrent2 = computed(() => compareVersions(buildInfo.value?.libtorrent ?? '0', '2') >= 0)
  const usesLibtorrent21 = computed(() => compareVersions(buildInfo.value?.libtorrent ?? '0', '2.1.0') >= 0)

  async function fetchAuthStatus() {
    const ver: string | false = await qbit.getVersion().catch(() => false)
    const auth_status = ver !== false
    await setAuthStatus(auth_status, ver || undefined)
    return auth_status
  }

  async function setAuthStatus(val: boolean, ver?: string) {
    isAuthenticated.value = val

    if (!val) {
      version.value = '0.0.0'
      webApiVersion.value = '0.0.0'
      buildInfo.value = undefined
      return
    }

    const promises: Promise<any>[] = []
    if (ver) {
      version.value = ver
    } else {
      promises.push(qbit.getVersion().then(v => (version.value = v)))
    }
    promises.push(
      qbit
        .getWebAPIVersion()
        .catch(() => '0.0.0')
        .then(v => (webApiVersion.value = v))
    )
    promises.push(qbit.getBuildInfo().then(v => (buildInfo.value = v)))
    await Promise.all(promises)
  }

  function isFeatureAvailable(required_version?: string) {
    if (!required_version) return true
    return compareVersions(version.value, required_version) >= 0
  }

  function isWebApiVersionAtLeast(required_version: string) {
    return compareVersions(webApiVersion.value, required_version) >= 0
  }

  async function login(username: string, password: string) {
    const response = await qbit.login({ username, password })
    await setAuthStatus(response.status < 300 && response.status >= 200)
    return response
  }

  async function logout() {
    await qbit.logout()
    await setAuthStatus(false)
  }

  async function toggleAlternativeMode() {
    return await qbit.toggleSpeedLimitsMode()
  }

  async function shutdownQbit() {
    return await qbit.shutdownApp()
  }

  async function sendTestEmail() {
    return await qbit.sendTestEmail()
  }

  return {
    isAuthenticated,
    version,
    webApiVersion,
    buildInfo,
    usesQbit5,
    usesQbit52,
    usesLibtorrent1,
    usesLibtorrent2,
    usesLibtorrent21,
    fetchAuthStatus,
    setAuthStatus,
    isFeatureAvailable,
    isWebApiVersionAtLeast,
    shutdownQbit,
    sendTestEmail,
    login,
    logout,
    toggleAlternativeMode,
    $reset: async () => {
      buildInfo.value = undefined
      version.value = '0.0.0'
      webApiVersion.value = '0.0.0'
      await logout()
    },
  }
})

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useAppStore, import.meta.hot))
}
