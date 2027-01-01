import { acceptHMRUpdate, defineStore } from 'pinia'
import { Ref, ref, shallowRef } from 'vue'

export type ChipColorKind = 'tag' | 'category'

export type ColoredItem = { kind: ChipColorKind; name: string }

export const useChipColorStore = defineStore('chipColors', () => {
  const tags = ref<Record<string, string>>({})
  const categories = ref<Record<string, string>>({})

  // Custom colors need vuetorrent-backend: this is only set once they have been loaded from it.
  const isAvailable = shallowRef(false)

  const colorsByKind: Record<ChipColorKind, Ref<Record<string, string>>> = { tag: tags, category: categories }

  // qBittorrent trims tag names (not category names).
  function normalizeName(kind: ChipColorKind, name: string) {
    return kind === 'tag' ? name.trim() : name
  }

  function getColor(kind: ChipColorKind, name: string): string | undefined {
    const colors = colorsByKind[kind].value
    return isAvailable.value && Object.hasOwn(colors, name) ? colors[name] : undefined
  }

  function setColor(kind: ChipColorKind, names: string[], color: string | null) {
    const next = { ...colorsByKind[kind].value }
    for (const name of names.map(name => normalizeName(kind, name)).filter(Boolean)) {
      if (color) next[name] = color
      else delete next[name]
    }
    colorsByKind[kind].value = next
  }

  function renameColor(kind: ChipColorKind, oldName: string, newName: string) {
    const colors = colorsByKind[kind].value
    if (!Object.hasOwn(colors, oldName) || oldName === normalizeName(kind, newName)) return

    const color = colors[oldName]
    setColor(kind, [oldName], null)
    setColor(kind, [newName], color)
  }

  function removeColors(kind: ChipColorKind, names: string[]) {
    if (names.some(name => Object.hasOwn(colorsByKind[kind].value, name))) setColor(kind, names, null)
  }

  return {
    tags,
    categories,
    isAvailable,
    getColor,
    setColor,
    renameColor,
    removeColors,
    $reset: () => {
      tags.value = {}
      categories.value = {}
      isAvailable.value = false
    },
  }
})

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useChipColorStore, import.meta.hot))
}
