import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { findBrokenMessages, fitSahifeCatalog } from './sahife-catalog.mjs'

const localesDirectory = path.resolve(import.meta.dirname ?? path.join(process.cwd(), 'scripts'), '../src/locales')
const read = (file) => JSON.parse(readFileSync(path.join(localesDirectory, file), 'utf8'))
const locales = readdirSync(path.join(localesDirectory, 'sahife'))
  .filter((file) => file.endsWith('.json'))
  .map((file) => file.replace('.json', ''))

describe("Sahife's catalogs", () => {
  it.each(locales)('%s has no broken message', (locale) => {
    expect(findBrokenMessages({ locale, translation: read(`sahife/${locale}.json`) })).toEqual([])
  })

  it.each(locales)('%s leaves the notices the licence words to English', (locale) => {
    const notices = read(`sahife/${locale}.json`).components.legalNotices
    for (const key of ['poweredBy', 'copyright', 'contributors', 'licenseSummary']) expect(notices).not.toHaveProperty(key)
  })
})

describe('findBrokenMessages', () => {
  it('reports broken syntax and a missing plural form', () => {
    const translation = { name: '{name', count: '{count, plural, one {# kitap}}', dash: 'a \u2014 b' }
    const errors = findBrokenMessages({ locale: 'tr', translation }).join('\n')

    expect(errors).toContain('invalid Vue I18n syntax in name')
    expect(errors).toMatch(/ICU .* count/)
    expect(errors).toContain('em dash is not allowed in dash')
  })
})

describe('fitSahifeCatalog', () => {
  const english = { menu: { save: 'Save', greet: 'Hello {name}', added: 'New upstream', moved: { inner: 'Inner' } } }

  it('leaves out what upstream removed, restructured or gave other placeholders', () => {
    const translation = { menu: { save: 'Kaydet', greet: 'Merhaba {user}', gone: 'Eski', moved: 'Metin' } }

    expect(fitSahifeCatalog({ locale: 'tr', english, translation })).toEqual({
      messages: { menu: { save: 'Kaydet' } },
      outdated: ['menu.greet', 'menu.gone', 'menu.moved'],
    })
  })

  it("puts Sahife's wording over upstream's and fills the gaps from upstream", () => {
    const translation = { menu: { save: 'Kaydet', greet: 'Merhaba {user}' } }
    const upstream = { menu: { save: 'Sakla', greet: 'Selam {name}', added: 'Yeni' } }

    expect(fitSahifeCatalog({ locale: 'tr', english, translation, upstream }).messages).toEqual({
      menu: { save: 'Kaydet', greet: 'Selam {name}', added: 'Yeni' },
    })
  })

  it('leaves a catalog that fits exactly as it is written', () => {
    const translation = read('sahife/uz.json')

    expect(fitSahifeCatalog({ locale: 'uz', english: translation, translation })).toEqual({ messages: translation, outdated: [] })
  })
})
