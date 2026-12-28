import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import en from '@/locales/en.json'

// The setup file turns branding off for every other spec.
vi.unmock('@/i18n/brand')
vi.resetModules()

const { i18n } = await import('.')
const { brandMessages } = await import('./brand')

describe('brandMessages', () => {
  it("shows the app's own name", () => {
    expect(i18n.global.t('components.legalNotices.title')).toBe('About Sahife')
    expect(i18n.global.t('book.merge.blockers.FOLDER_NOT_WRITABLE')).toBe('Sahife cannot write to one of the folders involved.')
  })

  it.each([
    ['the attribution', 'components.legalNotices.poweredBy', 'Powered by BookOrbit'],
    ['the KOReader plugin', 'settings.reader.koreader.pluginGuideTitle', 'BookOrbit plugin'],
    ['a whole group of support links', 'components.appHeader.githubStar.cta', 'Star BookOrbit on GitHub'],
  ])('keeps naming BookOrbit for %s', (_, key, text) => {
    expect(i18n.global.t(key)).toBe(text)
  })

  it('leaves the catalog it was given and its keys alone', () => {
    const branded = brandMessages(en)

    expect(en.components.legalNotices.title).toBe('About BookOrbit')
    expect(Object.keys(branded.settings.reader.kobo.activity)).toEqual(Object.keys(en.settings.reader.kobo.activity))
  })

  it('never swaps the name inside a placeholder', () => {
    const locales = resolve(process.cwd(), 'src/locales')

    const offenders = readdirSync(locales)
      .filter((name) => name.endsWith('.json'))
      .filter((name) => /\{\s*\w*BookOrbit\w*\s*[,}]/.test(readFileSync(resolve(locales, name), 'utf8')))

    expect(offenders).toEqual([])
  })
})
