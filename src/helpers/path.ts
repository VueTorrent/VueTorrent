import { extMap, FileType, typesMap } from '@/constants/vuetorrent'

export function basename(path: string | null | undefined) {
  if (!path) return ''

  const uniPath = path.replace(/\\/g, '/')
  if (uniPath.indexOf('/') === -1) return ''

  return uniPath.split('/').reverse()[0]
}

export function nearestDirectory(path: string | null | undefined): string {
  if (!path) return ''

  const lastSeparator = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))
  if (lastSeparator === -1) return ''

  return path.slice(0, lastSeparator + 1)
}

export function hasTrailingSeparator(path: string): boolean {
  return path.endsWith('/') || path.endsWith('\\')
}

export function stripTrailingSeparator(path: string): string {
  return hasTrailingSeparator(path) ? path.slice(0, -1) : path
}

export function joinPath(dirPath: string, name: string, separator: '/' | '\\'): string {
  if (!dirPath) return name
  return stripTrailingSeparator(dirPath) + separator + name
}

export function withTrailingSeparator(path: string, separator: '/' | '\\'): string {
  return hasTrailingSeparator(path) ? path : path + separator
}

/** Extracts the Windows drive root (e.g. `C:\`) from an absolute path. */
export function driveRoot(path: string, separator: '/' | '\\'): string | null {
  const match = /^[a-zA-Z]:/.exec(path)
  return match ? `${match[0]}${separator}` : null
}

export function splitExt(path: string | null | undefined): [string, string] {
  if (!path) return ['', '']

  const uniPath = path.replace(/\\/g, '/')
  const nameStart = uniPath.lastIndexOf('/') + 1
  const dotIndex = uniPath.lastIndexOf('.')
  // No dot in the file name (a dot in a directory doesn't count), or only the leading one of a hidden file
  if (dotIndex <= nameStart) return [uniPath, '']

  return [uniPath.slice(0, dotIndex), uniPath.slice(dotIndex + 1).toLocaleLowerCase()]
}

export function getExtType(ext: string): FileType {
  if (ext.startsWith('.')) {
    ext = ext.slice(1)
  }
  return extMap[ext.toLocaleLowerCase()] || FileType.UNKNOWN
}

export function getTypeIcon(type: FileType | null | undefined): string {
  return typesMap[type || FileType.UNKNOWN]
}

export function getFileIcon(filename: string): string {
  return getTypeIcon(getExtType(splitExt(filename.toLocaleLowerCase())[1]))
}
