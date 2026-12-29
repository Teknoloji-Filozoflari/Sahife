import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'

// The setup file hides Sahife's languages and name from every other spec.
vi.unmock('@/i18n/brand')
vi.unmock('../../../packages/types/src/sahife-locales')
vi.resetModules()

const { LOCALE_DIRECTIONS, LOCALE_LABELS, SUPPORTED_LOCALES, UPSTREAM_SUPPORTED_LOCALES, matchSupportedLocale } = await import('@bookorbit/types')
const { i18n, setI18nLocale } = await import('.')
const { formatDate, formatNumber } = await import('./formatters')
const { singleUserMessage } = await import('@/features/auth/single-user-messages')
const { default: LanguagePicker } = await import('@/components/LanguagePicker.vue')

const LANGUAGES = [
  ['az', 'Azərbaycanca', 'Yadda saxla', '3 kitab', 'Sahife haqqında'],
  ['kk', 'Қазақша', 'Сақтау', '3 кітап', 'Sahife туралы'],
  ['tk', 'Türkmençe', 'Ýatda sakla', '3 kitap', 'Sahife hakynda'],
  ['tr', 'Türkçe', 'Kaydet', '3 kitap', 'Sahife Hakkında'],
  ['uz', 'Oʻzbekcha', 'Saqlash', '3 kitob', 'Sahife haqida'],
] as const

describe("Sahife's languages", () => {
  afterEach(async () => {
    await setI18nLocale('en')
  })

  it('come after upstream, each listed once with a name and a direction', () => {
    expect(new Set(SUPPORTED_LOCALES).size).toBe(SUPPORTED_LOCALES.length)
    expect(SUPPORTED_LOCALES.slice(0, UPSTREAM_SUPPORTED_LOCALES.length)).toEqual([...UPSTREAM_SUPPORTED_LOCALES])
    for (const [locale, label] of LANGUAGES) {
      expect(SUPPORTED_LOCALES).toContain(locale)
      expect(LOCALE_LABELS[locale]).toBe(label)
      expect(LOCALE_DIRECTIONS[locale]).toBe('ltr')
    }
  })

  it.each([
    ['az-AZ', 'az'],
    ['az-Latn-AZ', 'az'],
    ['kk-KZ', 'kk'],
    ['tk-TM', 'tk'],
    ['tr-TR', 'tr'],
    ['uz-UZ', 'uz'],
    ['uz-Latn-UZ', 'uz'],
  ])('are picked for a browser set to %s', (tag, locale) => {
    expect(matchSupportedLocale([tag, 'en'])).toBe(locale)
  })

  it('can all be chosen in the language menu', () => {
    setActivePinia(createPinia())
    const names = mount(LanguagePicker)
      .findAll('button span[lang]')
      .map((name) => name.text())

    expect(names).toEqual(expect.arrayContaining(LANGUAGES.map(([, label]) => label)))
  })

  it.each(LANGUAGES)('%s shows its own text, plurals, dates and name', async (locale, _label, save, books, about) => {
    await setI18nLocale(locale)

    expect(document.documentElement.lang).toBe(locale)
    expect(i18n.global.t('common.save')).toBe(save)
    expect(i18n.global.t('components.appHeader.bookCount', { count: 3 })).toBe(books)
    expect(i18n.global.t('components.legalNotices.title')).toBe(about)
    expect(formatNumber(1234.5)).not.toBe('')
    expect(formatDate(new Date('2026-01-15T12:00:00Z'), { month: 'long', timeZone: 'UTC' })).not.toBe('January')
  })

  it.each(LANGUAGES)('%s keeps the notices the licence asks for', async (locale) => {
    await setI18nLocale(locale)

    expect(i18n.global.t('components.legalNotices.poweredBy')).toBe('Powered by BookOrbit')
    expect(i18n.global.t('components.legalNotices.copyright')).toBe('Copyright (C) 2025-2026 neon.')
  })

  it.each(LANGUAGES)('%s explains the single password in its own words', async (locale) => {
    const english = [singleUserMessage('localOnly'), singleUserMessage('passwordOnServer')]
    await setI18nLocale(locale)

    expect(singleUserMessage('localOnly')).not.toBe(english[0])
    expect(singleUserMessage('passwordOnServer')).toContain('.env')
    expect(singleUserMessage('passwordOnServer')).not.toBe(english[1])
  })
})
