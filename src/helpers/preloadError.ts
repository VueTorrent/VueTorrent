import { readonly, shallowRef } from 'vue'

const count = shallowRef(0)

export const preloadErrorCount = readonly(count)

export function trackPreloadErrors() {
  window.addEventListener('vite:preloadError', () => count.value++)
}
