import { computed, MaybeRefOrGetter, shallowRef, toValue, watchEffect } from 'vue'
import { comparators, flattenTree } from '@/helpers'
import { FileTreeSource, TreeFile, TreeFolder, TreeNode } from '@/types/vuetorrent'

function getEmptyRoot() {
  return new TreeFolder('(root)', '')
}

function compareNodes(a: TreeNode, b: TreeNode, sortBySize: boolean) {
  if (a.type === 'folder' && b.type === 'file') return -1
  if (a.type === 'file' && b.type === 'folder') return 1
  return (sortBySize && comparators.numeric.desc(a.size, b.size)) || comparators.textWithNumbers.asc(a.name, b.name)
}

function sortChildren(folder: TreeFolder, sortBySize: boolean) {
  folder.children.sort((a, b) => compareNodes(a, b, sortBySize))
  folder.children.forEach(child => {
    if (child.type === 'folder') sortChildren(child, sortBySize)
  })
}

/** How a `TreeNode` hierarchy is read by `flattenTree` and `TreeView`. Children are already sorted by `useFileTreeBuilder`. */
export const fileTreeNodeAccessors = {
  getKey: (node: TreeNode) => node.fullName,
  getChildren: (node: TreeNode) => (node.type === 'folder' ? node.children : []),
}

export function useFileTreeBuilder(items: MaybeRefOrGetter<FileTreeSource[]>, openedItems: MaybeRefOrGetter<Set<string>>, sortBySize: MaybeRefOrGetter<boolean> = false) {
  const tree = shallowRef(getEmptyRoot())

  const rows = computed(() => flattenTree<TreeNode>([tree.value], { ...fileTreeNodeAccessors, isExpanded: key => toValue(openedItems).has(key) }))
  const flatTree = computed(() => rows.value.map(row => row.node))

  function buildTree() {
    const rootNode = getEmptyRoot()
    const files = toValue(items) ?? []

    for (const file of files) {
      let cursor = rootNode
      // Normalize separators once: the leaf check below must compare against the
      // same normalized path that was split, or a backslash-separated name
      // (`root\sub\file.txt`) never matches its parent path and its segments
      // turn into phantom file/folder nodes.
      const normalizedName = file.name.replace(/\\/g, '/')
      normalizedName.split('/').reduce((parentPath, nodeName) => {
        const nextPath = parentPath === '' ? nodeName : parentPath + '/' + nodeName

        if (parentPath === normalizedName.substring(0, normalizedName.lastIndexOf('/'))) {
          cursor.children.push(new TreeFile(file, nodeName))
        } else {
          const folder = cursor.children.find(el => el.type === 'folder' && el.name === nodeName) as TreeFolder | undefined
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

    // Folder sizes are only known once the cache is built
    rootNode.buildCache()
    sortChildren(rootNode, toValue(sortBySize))
    tree.value = rootNode
  }

  watchEffect(() => {
    buildTree()
  })

  return { tree, flatTree }
}
