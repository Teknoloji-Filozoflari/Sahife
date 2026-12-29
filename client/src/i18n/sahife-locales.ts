type CatalogModule = { default: object }

const catalogs = import.meta.glob<CatalogModule>('../locales/sahife/*.json')

/**
 * Sahife's own catalog for a language, or undefined where only upstream has one. As it loads, the
 * `sahife:locales` Vite plugin fills it from upstream's catalog and drops what no longer fits the
 * English source, so those messages fall back to English.
 */
export function loadSahifeCatalog(locale: string): Promise<CatalogModule> | undefined {
  return catalogs[`../locales/sahife/${locale}.json`]?.()
}
