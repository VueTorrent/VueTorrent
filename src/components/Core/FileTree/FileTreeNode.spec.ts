import { createTestingPinia } from '@pinia/testing'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { fileTreeKey } from './context'
import FileTreeNode from './FileTreeNode.vue'
import { UseFileTreeReturn } from '@/composables'
import { FilePriority } from '@/constants/qbit'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { TreeFile, TreeFolder, TreeNode } from '@/types/vuetorrent'

function makeFile(index: number, availability: number) {
  return new TreeFile({ index, name: `folder/file${index}.txt`, size: 1000, priority: FilePriority.NORMAL, progress: 1, availability }, `file${index}.txt`)
}

function makeFolder(...children: TreeNode[]) {
  const folder = new TreeFolder('folder', 'folder')
  folder.children = children
  folder.buildCache()
  return folder
}

function getTitle(node: TreeNode) {
  const wrapper = mount(FileTreeNode, {
    props: { node, expanded: false, toggle: () => {} },
    global: {
      plugins: [createTestingPinia(), i18n, vuetify],
      provide: { [fileTreeKey as symbol]: { tree: {} as UseFileTreeReturn, showProgress: true } },
    },
  })
  return wrapper.attributes('title')
}

describe('FileTreeNode.vue', () => {
  it('shows the progress and availability of a file', () => {
    expect(getTitle(makeFile(0, 0.5))).toBe('100 % / 50.0 %')
  })

  it('shows the availability of a folder', () => {
    expect(getTitle(makeFolder(makeFile(0, 1), makeFile(1, 0.5)))).toBe('100 % / 75.0 %')
  })

  // qBittorrent reports -1 for every file of a torrent it has no piece availability for, e.g. a seeding torrent
  it('shows N/A for a file without availability data', () => {
    expect(getTitle(makeFile(0, -1))).toBe('100 % / N/A')
  })

  it('shows N/A for a folder without availability data', () => {
    expect(getTitle(makeFolder(makeFile(0, -1), makeFile(1, -1)))).toBe('100 % / N/A')
  })
})
