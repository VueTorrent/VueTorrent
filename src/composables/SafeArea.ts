import { createSharedComposable, useEventListener } from '@vueuse/core'
import { computed, shallowRef } from 'vue'

/** Height of the top app bar's content row, without the safe area */
export const APP_BAR_CONTENT_HEIGHT = 64

/** `env()` can only be resolved by CSS, so let the browser compute it on a throwaway element */
function measureSafeAreaTop() {
  if (typeof document === 'undefined' || !document.body) return 0

  const probe = document.createElement('div')
  probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top, 0px)'
  document.body.appendChild(probe)
  const value = parseFloat(getComputedStyle(probe).paddingTop)
  probe.remove()

  return Number.isFinite(value) ? value : 0
}

/**
 * The space the OS reserves at the top of the screen (notch / status bar), which is non-zero in standalone iOS PWAs.
 *
 * `appBarHeight` is the full height of the top app bar: its content row plus the safe area it extends under.
 * It must be used wherever the layout needs to know how much room the app bar takes, since Vuetify only knows the `height` it was given.
 */
export const useSafeArea = createSharedComposable(() => {
  const top = shallowRef(measureSafeAreaTop())

  function update() {
    top.value = measureSafeAreaTop()
  }
  useEventListener(window, ['resize', 'orientationchange'], update)

  const appBarHeight = computed(() => APP_BAR_CONTENT_HEIGHT + top.value)

  return { top, appBarHeight }
})
