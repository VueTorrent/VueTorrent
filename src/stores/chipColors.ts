import { acceptHMRUpdate, defineStore } from 'pinia'
import { Ref, ref, shallowRef } from 'vue'

export type ChipColorKind = 'tag'

export const useChipColorStore = defineStore('chipColors', () => {
  const tags = ref<Record<string, string>>({})

  // Custom colors need vuetorrent-backend: this is only set once they have been loaded from it.
  const isAvailable = shallowRef(false)

  const colorsByKind: Record<ChipColorKind, Ref<Record<string, string>>> = { tag: tags }

  function getColor(kind: ChipColorKind, name: string): string | undefined {
    const colors = colorsByKind[kind].value
    return isAvailable.value && Object.hasOwn(colors, name) ? colors[name] : undefined
  }

  function setColor(kind: ChipColorKind, names: string[], color: string | null) {
    const next = { ...colorsByKind[kind].value }
    // qBittorrent trims tag names.
    for (const name of names.map(name => name.trim()).filter(Boolean)) {
      if (color) next[name] = color
      else delete next[name]
    }
    colorsByKind[kind].value = next
  }

  function renameColor(kind: ChipColorKind, oldName: string, newName: string) {
    const colors = colorsByKind[kind].value
    if (!Object.hasOwn(colors, oldName) || oldName === newName.trim()) return

    const color = colors[oldName]
    setColor(kind, [oldName], null)
    setColor(kind, [newName], color)
  }

  function removeColors(kind: ChipColorKind, names: string[]) {
    if (names.some(name => Object.hasOwn(colorsByKind[kind].value, name))) setColor(kind, names, null)
  }

  return {
    tags,
    isAvailable,
    getColor,
    setColor,
    renameColor,
    removeColors,
    $reset: () => {
      tags.value = {}
      isAvailable.value = false
    },
  }
})

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useChipColorStore, import.meta.hot))
}
