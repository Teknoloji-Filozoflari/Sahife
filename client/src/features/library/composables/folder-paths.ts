/** A Windows path as the desktop app's server writes it: `C:\Kitaplar` is `/C/Kitaplar`. Others stay as typed. */
export function fromWindowsPath(path: string): string {
  const typed = path.trim().replace(/^"(.*)"$/, '$1')
  const drive = /^([A-Za-z]):(?:[\\/]+(.*))?$/.exec(typed)
  if (drive) return `/${drive[1]!.toUpperCase()}${drive[2] === undefined ? '' : `/${drive[2].replace(/\\/g, '/')}`}`
  const share = /^\\\\([^\\/]+[\\/].*)$/.exec(typed)
  return share ? `/UNC/${share[1]!.replace(/\\/g, '/')}` : path
}

export function normalizeFolderPath(path: string): string {
  const trimmed = fromWindowsPath(path).trim() || '/'
  if (trimmed === '/') return '/'
  return trimmed.replace(/\/+$/, '')
}

export function coveringFolderPath(path: string, candidates: string[]): string | null {
  const normalized = normalizeFolderPath(path)
  return (
    candidates
      .map(normalizeFolderPath)
      .filter((candidate) => candidate !== normalized && isPathInside(normalized, candidate))
      .sort((a, b) => b.length - a.length)[0] ?? null
  )
}

export function consolidateFolderPaths(paths: string[]): string[] {
  const unique = [...new Set(paths.map(normalizeFolderPath))]
  return unique.filter((path) => !unique.some((candidate) => candidate !== path && isPathInside(path, candidate)))
}

function isPathInside(path: string, parent: string): boolean {
  return parent === '/' ? path.startsWith('/') : path.startsWith(`${parent}/`)
}
