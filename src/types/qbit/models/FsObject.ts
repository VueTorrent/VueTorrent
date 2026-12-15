interface BaseFsObject {
  /** name of the file system entry, without parent path */
  name: string
  /** file system entry's creation date, in seconds from epoch */
  creation_date: number
  /** file system entry's last access date, in seconds from epoch */
  last_access_date: number
  /** file system entry's last modification date, in seconds from epoch */
  last_modification_date: number
}

export interface FsDir extends BaseFsObject {
  type: 'dir'
}

export interface FsFile extends BaseFsObject {
  type: 'file'
  /** file size, in bytes */
  size: number
}

export type FsObject = FsFile | FsDir

export function isFile(obj: FsObject): obj is FsFile {
  return obj.type === 'file'
}

export function isDir(obj: FsObject): obj is FsDir {
  return obj.type === 'dir'
}
