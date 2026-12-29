import { config } from '@vue/test-utils'
import { vi } from 'vitest'
import { i18n } from '@/i18n'

// Specs that come from upstream assert upstream's copy, name included. Leaving the catalog unbranded here
// lets them merge unchanged; src/i18n/brand.spec.ts covers the swap to Sahife's name.
vi.mock('@/i18n/brand', () => ({ brandMessages: <T>(messages: T): T => messages }))

// They count and order upstream's languages too, so the ones Sahife adds stay out of them.
// src/i18n/sahife-locales.spec.ts covers those.
vi.mock('../../packages/types/src/sahife-locales', () => ({ SAHIFE_LOCALES: [], SAHIFE_LOCALE_LABELS: {}, SAHIFE_LOCALE_DIRECTIONS: {} }))

// Fails loudly if `--no-experimental-webstorage` ever stops reaching the workers (see the execArgv
// note in vitest.config.ts). Node's own Web Storage globals shadow jsdom's, and the resulting
// `localStorage` reads as undefined, which otherwise surfaces as hundreds of unrelated "Cannot read
// properties of undefined" failures rather than as the configuration problem it is.
if (typeof window !== 'undefined' && !globalThis.localStorage) {
  throw new Error('jsdom localStorage is missing: Node built-in web storage is shadowing it. Check test.execArgv in vitest.config.ts.')
}

// Install vue-i18n globally for all component tests so useI18n()/t() resolve real
// English messages (matching existing English text assertions) instead of throwing.
config.global.plugins = [...(config.global.plugins ?? []), i18n]

// jsdom ships no IntersectionObserver, and infinite-scroll views construct one on mount.
if (!('IntersectionObserver' in globalThis)) {
  class IntersectionObserverStub {
    readonly root = null
    readonly rootMargin = ''
    readonly scrollMargin = ''
    readonly thresholds: ReadonlyArray<number> = []
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords(): IntersectionObserverEntry[] {
      return []
    }
  }
  // Configurable so individual specs can still install their own spying observer.
  Object.defineProperty(globalThis, 'IntersectionObserver', { configurable: true, writable: true, value: IntersectionObserverStub })
}
