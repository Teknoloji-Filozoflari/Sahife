import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { Plugin } from 'vite'
import { fitSahifeCatalog } from '../scripts/sahife-catalog.mjs'

const SAHIFE_CATALOG = /[\\/]src[\\/]locales[\\/]sahife[\\/]([A-Za-z-]+)\.json$/

/**
 * Sahife's catalogs are not on Crowdin, so nothing updates them when upstream renames a message or
 * changes its placeholders. This fits each one to today's English source as it loads: such messages
 * are left out, which shows them in English, and upstream's own translation fills what is missing.
 */
export function sahifeLocalesPlugin(): Plugin {
  return {
    name: 'sahife:locales',
    enforce: 'pre',
    async load(id) {
      const file = id.replace(/\?.*$/, '')
      const locale = SAHIFE_CATALOG.exec(file)?.[1]
      if (!locale) return null

      const upstreamDirectory = join(dirname(file), '..')
      const read = async (path: string) => {
        this.addWatchFile(path)
        return JSON.parse(await readFile(path, 'utf8')) as object
      }
      const upstreamFile = join(upstreamDirectory, `${locale}.json`)
      const { messages, outdated } = fitSahifeCatalog({
        locale,
        english: await read(join(upstreamDirectory, 'en.json')),
        translation: await read(file),
        upstream: existsSync(upstreamFile) ? await read(upstreamFile) : {},
      })
      if (outdated.length > 0)
        this.warn(`${locale}: ${outdated.length} messages no longer fit the English source and are left out: ${outdated.join(', ')}`)
      return JSON.stringify(messages)
    },
    outputOptions(options) {
      const upstreamName = options.chunkFileNames ?? 'assets/[name]-[hash].js'
      return {
        ...options,
        // The name the service worker knows upstream's catalogs by, so it skips these until one is chosen.
        chunkFileNames: (chunk) => {
          if (chunk.facadeModuleId && SAHIFE_CATALOG.test(chunk.facadeModuleId)) return 'assets/locale-catalog-[name]-[hash].js'
          return typeof upstreamName === 'function' ? upstreamName(chunk) : upstreamName
        },
      }
    },
  }
}
