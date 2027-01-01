/**
 * Check if user is on Windows
 */
export const isWindows = window.navigator.userAgent.toLowerCase().includes('windows')

/**
 * Check if user is on MAC
 */
export const isMac = window.navigator.userAgent.toLowerCase().includes('mac')

/**
 * Check Ctrl/Cmd key
 */
export function doesCommand(e: { metaKey: boolean; ctrlKey: boolean }): boolean {
  return isMac ? e.metaKey : e.ctrlKey
}

/**
 * Check if a key is typed into a text field, where it must not trigger a shortcut.
 * A v-select also focuses an input, but with inputmode="none" as it takes no text.
 */
export function isTyping(e: KeyboardEvent): boolean {
  return e.target instanceof Element && e.target.matches('input:not([type="checkbox"], [inputmode="none"]), textarea')
}

export function openLink(link: string) {
  window.open(link, '_blank', 'noopener noreferrer')
}

export function downloadBlobData(filename: string, blob: Blob) {
  const href = URL.createObjectURL(blob)
  downloadFromUrl(filename, href)
  URL.revokeObjectURL(href)
}

export function downloadFromUrl(filename: string, url: string) {
  const el = Object.assign(document.createElement('a'), { href: url, download: filename, style: { opacity: '0' } })
  document.body.appendChild(el)
  el.click()
  el.remove()
}
