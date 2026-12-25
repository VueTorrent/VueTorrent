import comparators from './comparators'
import { joinPath } from './path'
import { CATEGORY_FOLDER_NAME_WEBAPI_VERSION } from './subcategories'
import type { BuildInfo, Category } from '@/types/qbit/models'
import type { CategoryNode } from '@/types/vuetorrent'

const SEPARATOR = '/'

/**
 * `legacy`: before qBittorrent 5.3, `Utils::Fs::toValidPath` replaced `: ? " * < > |` with a space on every platform.
 * `current`: since qBittorrent 5.3, `Utils::Fs::toValidFileName` also depends on the platform of the server.
 * See `src/base/utils/fs.cpp` in qBittorrent (at release-5.3.1 and release-5.2.0).
 */
type FolderNameRules = 'legacy' | 'current'

const FOLDER_NAME_PAD = '_'
const WINDOWS_RESERVED_CHARACTERS = new Set(['\\', '<', '>', ':', '"', '|', '?', '*'])
const WINDOWS_DEVICE_NAME_SUFFIXES = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '¹', '²', '³']
const WINDOWS_RESERVED_DEVICE_NAMES = new Set([
  'CON',
  'PRN',
  'AUX',
  'NUL',
  ...WINDOWS_DEVICE_NAME_SUFFIXES.map(suffix => `COM${suffix}`),
  ...WINDOWS_DEVICE_NAME_SUFFIXES.map(suffix => `LPT${suffix}`),
])

function isReservedCharacter(char: string, platform: BuildInfo['platform'] | undefined) {
  const code = char.codePointAt(0)!
  if (code < 32 || code === 127 || char === '/') return true

  switch (platform) {
    case 'windows':
      return WINDOWS_RESERVED_CHARACTERS.has(char)
    case 'macos':
      return char === ':'
    default:
      return false
  }
}

export function resolveFolderNameRules(isWebApiVersionAtLeast: (version: string) => boolean): FolderNameRules {
  return isWebApiVersionAtLeast(CATEGORY_FOLDER_NAME_WEBAPI_VERSION) ? 'current' : 'legacy'
}

/** The folder name that qBittorrent derives from one segment of a category name, to build the implicit save path of a category. */
export function toServerFolderName(name: string, rules: FolderNameRules, platform?: BuildInfo['platform']): string {
  if (rules === 'legacy') return name.replace(/[:?"*<>|]+/g, ' ')

  const trimmed = name.trim()
  if (trimmed === '' || trimmed === '.' || trimmed === '..') return FOLDER_NAME_PAD

  let valid = ''
  for (const char of trimmed) {
    if (!isReservedCharacter(char, platform)) {
      valid += char
    } else if (!valid.endsWith(FOLDER_NAME_PAD)) {
      valid += FOLDER_NAME_PAD
    }
  }

  if (platform === 'windows') {
    valid = valid.replace(/[. ]+$/, '')

    // A device name, in any case and also with an extension, gets `_1` before the extension: `con.txt` becomes `con_1.txt`
    const dot = valid.lastIndexOf('.')
    const baseName = dot === -1 ? valid : valid.slice(0, dot)
    if (WINDOWS_RESERVED_DEVICE_NAMES.has(baseName.toUpperCase())) {
      valid = baseName + FOLDER_NAME_PAD + '1' + valid.slice(baseName.length)
    }
  }

  return valid.trim()
}

export function isCategoryOrDescendant(category: string, ancestor: string) {
  return category === ancestor || category.startsWith(ancestor + SEPARATOR)
}

function compareCategoryNames(a: string, b: string) {
  return comparators.arrayTextStrict.asc(a.split(SEPARATOR), b.split(SEPARATOR))
}

/**
 * The same rule as qBittorrent: no backslash, no leading or trailing slash and no empty segment. The empty name is valid.
 * Source: `Session::isValidCategoryName` in qBittorrent `src/base/bittorrent/sessionimpl.cpp:443`.
 */
export function isValidCategoryName(name: string) {
  return name === '' || /^([^\\/]|[^\\/]([^\\/]|\/(?=[^/]))*[^\\/])$/.test(name)
}

function isAbsolutePath(path: string) {
  return path.startsWith('/') || path.startsWith('\\') || /^[a-zA-Z]:/.test(path)
}

/**
 * The save path qBittorrent gives a category: its own, or else its parent's path plus its own name.
 * A relative path is resolved against the default save path.
 * Only the segments taken from category names are passed through `toFolderName`, as the server does. A save path that was set is used as it is.
 * @since WebAPI >= v2.10.4 (qBittorrent 5.0.0)
 */
export function resolveCategorySavePath(
  category: string,
  getSavePath: (category: string) => string | undefined,
  defaultSavePath: string,
  toFolderName: (segment: string) => string = segment => segment
): string {
  const separator = defaultSavePath.includes('\\') && !defaultSavePath.includes('/') ? '\\' : '/'

  function resolve(name: string): string {
    if (name === '') return defaultSavePath

    const own = getSavePath(name)
    if (own) return isAbsolutePath(own) ? own : joinPath(defaultSavePath, own, separator)

    const index = name.lastIndexOf('/')
    return joinPath(index === -1 ? defaultSavePath : resolve(name.slice(0, index)), toFolderName(name.slice(index + 1)), separator)
  }

  return resolve(category)
}

function makeNode(category: Category, ownCount: number, parent?: CategoryNode): CategoryNode {
  return {
    ...category,
    shortName: parent ? category.name.slice(parent.name.length + SEPARATOR.length) : category.name,
    parent: parent?.name,
    ownCount,
    totalCount: ownCount,
    children: [],
  }
}

/**
 * Build the category tree.
 * A category is attached to its nearest existing ancestor, or becomes a root if it has none.
 * When `nested` is false, every category is a root with its own count only.
 */
export function buildCategoryTree(categories: Category[], ownCounts: ReadonlyMap<string, number>, nested: boolean): CategoryNode[] {
  if (!nested) {
    return categories.map(category => makeNode(category, ownCounts.get(category.name) ?? 0))
  }

  const sorted = [...categories].sort((a, b) => compareCategoryNames(a.name, b.name))
  const roots: CategoryNode[] = []
  const nodes: CategoryNode[] = []
  const nodesByName = new Map<string, CategoryNode>()
  const ancestors: CategoryNode[] = []

  for (const category of sorted) {
    while (ancestors.length > 0 && !isCategoryOrDescendant(category.name, ancestors[ancestors.length - 1].name)) {
      ancestors.pop()
    }

    const parent = ancestors[ancestors.length - 1]
    const node = makeNode(category, ownCounts.get(category.name) ?? 0, parent)
    if (parent) {
      parent.children.push(node)
    } else {
      roots.push(node)
    }
    nodes.push(node)
    nodesByName.set(node.name, node)
    ancestors.push(node)
  }

  // Descendants always follow their ancestor, so a reverse pass sees every child's final count before its parent.
  for (let i = nodes.length - 1; i >= 0; i--) {
    const parentName = nodes[i].parent
    if (parentName !== undefined) nodesByName.get(parentName)!.totalCount += nodes[i].totalCount
  }

  return roots
}

/** The torrent count shown next to a category: its own, and for a category with subcategories also the total with them (`own/total`). */
export function formatCategoryCount(node: CategoryNode) {
  return node.children.length > 0 ? `${node.ownCount}/${node.totalCount}` : `${node.ownCount}`
}

export function flattenCategoryTree(tree: CategoryNode[]): CategoryNode[] {
  const result: CategoryNode[] = []
  const stack = [...tree].reverse()
  while (stack.length > 0) {
    const node = stack.pop()!
    result.push(node)
    for (let i = node.children.length - 1; i >= 0; i--) stack.push(node.children[i])
  }
  return result
}
