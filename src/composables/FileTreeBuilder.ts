import { computed, MaybeRefOrGetter, shallowRef, toValue, watchEffect } from 'vue'
import { comparators, flattenTree } from '@/helpers'
import { FileTreeSource, TreeFile, TreeFolder, TreeNode } from '@/types/vuetorrent'

function getEmptyRoot() {
  return new TreeFolder('(root)', '')
}

function compareNodes(a: TreeNode, b: TreeNode) {
  if (a.type === 'folder' && b.type === 'file') return -1
  if (a.type === 'file' && b.type === 'folder') return 1
  return comparators.textWithNumbers.asc(a.name, b.name)
}

function sortChildren(folder: TreeFolder) {
  folder.children.sort(compareNodes)
  folder.children.forEach(child => {
    if (child.type === 'folder') sortChildren(child)
  })
}

/** How a `TreeNode` hierarchy is read by `flattenTree` and `TreeView`. Children are already sorted by `useFileTreeBuilder`. */
export const fileTreeNodeAccessors = {
  getKey: (node: TreeNode) => node.fullName,
  getChildren: (node: TreeNode) => (node.type === 'folder' ? node.children : []),
}

export function useFileTreeBuilder(items: MaybeRefOrGetter<FileTreeSource[]>, openedItems: MaybeRefOrGetter<Set<string>>) {
  const tree = shallowRef(getEmptyRoot())

  const rows = computed(() => flattenTree<TreeNode>([tree.value], { ...fileTreeNodeAccessors, isExpanded: key => toValue(openedItems).has(key) }))
  const flatTree = computed(() => rows.value.map(row => row.node))

  function buildTree() {
    const rootNode = getEmptyRoot()
    const files = toValue(items) ?? []

    for (const file of files) {
      let cursor = rootNode
      file.name
        .replace(/\\/g, '/')
        .split('/')
        .reduce((parentPath, nodeName) => {
          const nextPath = parentPath === '' ? nodeName : parentPath + '/' + nodeName

          if (parentPath === file.name.substring(0, file.name.lastIndexOf('/'))) {
            cursor.children.push(new TreeFile(file, nodeName))
          } else {
            const folder = cursor.children.find(el => el.name === nodeName) as TreeFolder | undefined
            if (folder) {
              cursor = folder
            } else {
              const newFolder = new TreeFolder(nodeName, nextPath)
              cursor.children.push(newFolder)
              cursor = newFolder
            }
          }

          return nextPath
        }, '')
    }

    sortChildren(rootNode)
    tree.value = rootNode

    rootNode.buildCache()
  }

  watchEffect(() => {
    buildTree()
  })

  return { tree, flatTree }
}
