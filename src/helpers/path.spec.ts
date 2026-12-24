import { basename, getExtType, getFileIcon, getTypeIcon, hasTrailingSeparator, nearestDirectory, splitExt, stripTrailingSeparator, withTrailingSeparator } from './path'
import { FileType } from '@/constants/vuetorrent'

describe('helpers/path/basename', () => {
  test('*NIX :: should return basename on files', () => {
    expect(basename('/dir1/file1.txt')).toEqual('file1.txt')
  })

  test('*NIX :: should return basename on folders', () => {
    expect(basename('/dir1/dir2')).toEqual('dir2')
  })

  test('*NIX :: should return empty string on trailing separator', () => {
    expect(basename('/dir1/dir2/')).toEqual('')
  })

  test('DOS :: should return basename on files', () => {
    expect(basename('C:\\dir1\\file1.txt')).toEqual('file1.txt')
  })

  test('DOS :: should return basename on folders', () => {
    expect(basename('C:\\dir1\\dir2')).toEqual('dir2')
  })

  test('DOS :: should return empty string on trailing separator', () => {
    expect(basename('C:\\dir1\\dir2\\')).toEqual('')
  })

  test('should return empty string on invalid path', () => {
    expect(basename('')).toEqual('')
    expect(basename(null)).toEqual('')
    expect(basename(undefined)).toEqual('')
  })

  test('should return the name itself for a single-segment relative path', () => {
    expect(basename('downloads')).toEqual('downloads')
    expect(basename('file1.txt')).toEqual('file1.txt')
    expect(basename('.hiddenfile')).toEqual('.hiddenfile')
  })
})

describe('helpers/path/nearestDirectory', () => {
  test('*NIX :: should return parent dir of a file', () => {
    expect(nearestDirectory('/dir1/file1.txt')).toEqual('/dir1/')
  })

  test('*NIX :: should return parent dir of a folder', () => {
    expect(nearestDirectory('/dir1/dir2')).toEqual('/dir1/')
  })

  test('*NIX :: should return itself on trailing separator', () => {
    expect(nearestDirectory('/dir1/dir2/')).toEqual('/dir1/dir2/')
  })

  test('*NIX :: should return root on root', () => {
    expect(nearestDirectory('/')).toEqual('/')
  })

  test('DOS :: should return parent dir of a file', () => {
    expect(nearestDirectory('C:\\dir1\\file1.txt')).toEqual('C:\\dir1\\')
  })

  test('DOS :: should return parent dir of a folder', () => {
    expect(nearestDirectory('C:\\dir1\\dir2')).toEqual('C:\\dir1\\')
  })

  test('DOS :: should return itself on trailing separator', () => {
    expect(nearestDirectory('C:\\dir1\\dir2\\')).toEqual('C:\\dir1\\dir2\\')
  })

  test('should handle mixed separators using the last one found', () => {
    expect(nearestDirectory('C:/dir1\\dir2')).toEqual('C:/dir1\\')
  })

  test('should return empty string when there is no separator', () => {
    expect(nearestDirectory('relative')).toEqual('')
  })

  test('should return empty string on invalid path', () => {
    expect(nearestDirectory('')).toEqual('')
    expect(nearestDirectory(null)).toEqual('')
    expect(nearestDirectory(undefined)).toEqual('')
  })
})

describe('helpers/path/hasTrailingSeparator', () => {
  test('*NIX :: should be true for a trailing separator', () => {
    expect(hasTrailingSeparator('/dir1/dir2/')).toBe(true)
  })

  test('DOS :: should be true for a trailing separator', () => {
    expect(hasTrailingSeparator('C:\\dir1\\dir2\\')).toBe(true)
  })

  test('should be false for a path without a trailing separator', () => {
    expect(hasTrailingSeparator('/dir1/dir2')).toBe(false)
  })

  test('should be false for an empty string', () => {
    expect(hasTrailingSeparator('')).toBe(false)
  })
})

describe('helpers/path/stripTrailingSeparator', () => {
  test('*NIX :: should strip a trailing separator', () => {
    expect(stripTrailingSeparator('/dir1/dir2/')).toEqual('/dir1/dir2')
  })

  test('DOS :: should strip a trailing separator', () => {
    expect(stripTrailingSeparator('C:\\dir1\\dir2\\')).toEqual('C:\\dir1\\dir2')
  })

  test('should leave a path without a trailing separator unchanged', () => {
    expect(stripTrailingSeparator('/dir1/dir2')).toEqual('/dir1/dir2')
  })

  test('should leave an empty string unchanged', () => {
    expect(stripTrailingSeparator('')).toEqual('')
  })
})

describe('helpers/path/withTrailingSeparator', () => {
  test('*NIX :: should append the given trailing separator', () => {
    expect(withTrailingSeparator('/dir1/dir2', '/')).toEqual('/dir1/dir2/')
  })

  test('DOS :: should append the given trailing separator', () => {
    expect(withTrailingSeparator('C:\\dir1\\dir2', '\\')).toEqual('C:\\dir1\\dir2\\')
  })

  test('*NIX :: should leave a path with a trailing separator unchanged', () => {
    expect(withTrailingSeparator('/dir1/dir2/', '/')).toEqual('/dir1/dir2/')
  })

  test('DOS :: should leave a path with a trailing separator unchanged', () => {
    expect(withTrailingSeparator('C:\\dir1\\dir2\\', '\\')).toEqual('C:\\dir1\\dir2\\')
  })

  test('should append the given separator when there is none', () => {
    expect(withTrailingSeparator('relative', '/')).toEqual('relative/')
  })
})

describe('helpers/path/splitExt', () => {
  it('should return filename and extension for a simple file', () => {
    expect(splitExt('file.txt')).toEqual(['file', 'txt'])
  })

  it('should return filename and empty string for file without extension', () => {
    expect(splitExt('file')).toEqual(['file', ''])
  })

  it('should handle files with multiple dots correctly', () => {
    expect(splitExt('my.file.name.txt')).toEqual(['my.file.name', 'txt'])
  })

  it('should return empty strings for empty input', () => {
    expect(splitExt('')).toEqual(['', ''])
  })

  it('should return empty strings for null input', () => {
    expect(splitExt(null)).toEqual(['', ''])
  })

  it('should return empty strings for undefined input', () => {
    expect(splitExt(undefined)).toEqual(['', ''])
  })

  it('should handle paths with directories correctly', () => {
    expect(splitExt('/path/to/file.txt')).toEqual(['/path/to/file', 'txt'])
  })

  it('should handle Windows-style paths correctly', () => {
    expect(splitExt('C:\\path\\to\\file.txt')).toEqual(['C:/path/to/file', 'txt'])
  })

  it('should handle files starting with a dot', () => {
    expect(splitExt('.hiddenfile')).toEqual(['.hiddenfile', ''])
  })

  it('should treat files with only extension as hidden', () => {
    expect(splitExt('.txt')).toEqual(['.txt', ''])
  })

  it('should ignore dots in directory names', () => {
    expect(splitExt('Show.S01.1080p/README')).toEqual(['Show.S01.1080p/README', ''])
    expect(splitExt('Show.S01.1080p\\README')).toEqual(['Show.S01.1080p/README', ''])
    expect(splitExt('Show.S01.1080p/episode.mkv')).toEqual(['Show.S01.1080p/episode', 'mkv'])
  })

  it('should handle files starting with a dot in a directory', () => {
    expect(splitExt('dir/.hiddenfile')).toEqual(['dir/.hiddenfile', ''])
    expect(splitExt('dir/.hiddenfile.txt')).toEqual(['dir/.hiddenfile', 'txt'])
  })
})

describe('helpers/path/getExtType', () => {
  it('should return the correct type for a known extension', () => {
    expect(getExtType('txt')).toEqual(FileType.DOCUMENT)
  })

  it('should return the correct type for an upper-cased extension', () => {
    expect(getExtType('TXT')).toEqual(FileType.DOCUMENT)
  })

  it('should strip dot', () => {
    expect(getExtType('.txt')).toEqual(FileType.DOCUMENT)
  })

  it('should return unknown for an unknown extension', () => {
    expect(getExtType('unknown')).toBe(FileType.UNKNOWN)
  })
})

describe('helpers/path/getTypeIcon', () => {
  it('should return icon if type exists', () => {
    expect(getTypeIcon(FileType.DOCUMENT)).toEqual('mdi-file-document')
  })

  it('should return generic icon if type is unknown', () => {
    expect(getTypeIcon(FileType.UNKNOWN)).toEqual('mdi-file')
  })

  it('should return generic icon if type is invalid', () => {
    expect(getTypeIcon(undefined)).toEqual('mdi-file')
    expect(getTypeIcon(null)).toEqual('mdi-file')
  })
})

describe('helpers/path/getFileIcon', () => {
  it('should return the correct icon for a known file type', () => {
    expect(getFileIcon('file.txt')).toEqual('mdi-file-document')
  })

  it('should return the default icon for an unknown file type', () => {
    expect(getFileIcon('file.unknown')).toEqual('mdi-file')
  })

  it('should handle filenames with multiple dots correctly', () => {
    expect(getFileIcon('my.file.name.txt')).toEqual('mdi-file-document')
  })

  it('should handle filenames with upper-cased extension', () => {
    expect(getFileIcon('DOCUMENT.TXT')).toEqual('mdi-file-document')
  })

  it('should return the default icon for files without extension', () => {
    expect(getFileIcon('file')).toEqual('mdi-file')
  })

  it('should handle files starting with a dot', () => {
    expect(getFileIcon('.hiddenfile')).toEqual('mdi-file')
  })

  it('should treat files with only extension as hidden', () => {
    expect(getFileIcon('.txt')).toEqual('mdi-file')
  })
})
