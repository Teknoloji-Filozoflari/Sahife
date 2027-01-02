import { describe, expect, it } from 'vitest'
import { consolidateFolderPaths, coveringFolderPath, normalizeFolderPath } from '../folder-paths'

describe('folder path selection', () => {
  it('normalizes trailing slashes without changing the filesystem root', () => {
    expect(normalizeFolderPath('/books/')).toBe('/books')
    expect(normalizeFolderPath('/')).toBe('/')
  })

  it('writes Windows paths the way the desktop server does', () => {
    expect(normalizeFolderPath('c:\\Users\\Ayşe\\Kitaplar\\')).toBe('/C/Users/Ayşe/Kitaplar')
    expect(normalizeFolderPath('"D:\\Kitaplar"')).toBe('/D/Kitaplar')
    expect(normalizeFolderPath('D:\\')).toBe('/D')
    expect(normalizeFolderPath('\\\\nas\\kitaplar')).toBe('/UNC/nas/kitaplar')
  })

  it('keeps only top-level paths when selections overlap', () => {
    expect(consolidateFolderPaths(['/books/fiction', '/audio', '/books', '/books/fantasy'])).toEqual(['/audio', '/books'])
  })

  it('preserves the order of unrelated folders', () => {
    expect(consolidateFolderPaths(['/library/zz', '/library/alpha-long', '/library/m'])).toEqual(['/library/zz', '/library/alpha-long', '/library/m'])
  })

  it('finds the selected path that already covers a nested folder', () => {
    expect(coveringFolderPath('/books/fiction/scifi', ['/books', '/books/fiction'])).toBe('/books/fiction')
  })
})
