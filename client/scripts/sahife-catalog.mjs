import { findInvalidTargetMessages, flattenCatalog, validateCatalogs } from './locale-catalog-validation.mjs'

function nest(flat) {
  const root = {}
  for (const [key, message] of flat) {
    const parts = key.split('.')
    const last = parts.pop()
    let node = root
    for (const part of parts) node = node[part] ??= {}
    node[last] = message
  }
  return root
}

function fitting({ locale, reference, catalog }) {
  const catalogs = new Map([
    ['en', reference],
    [locale, catalog],
  ])
  const outdated = findInvalidTargetMessages({ catalogs }).map(({ key }) => key)
  const dropped = new Set(outdated)
  return { outdated, kept: [...catalog].filter(([key]) => !dropped.has(key)) }
}

/**
 * The messages of a Sahife catalog that upstream's English source still has, with the same
 * placeholders. Upstream's translation fills the gaps; whatever neither has falls back to English.
 */
export function fitSahifeCatalog({ locale, english, translation, upstream = {} }) {
  const reference = flattenCatalog(english)
  const own = fitting({ locale, reference, catalog: flattenCatalog(translation) })
  const theirs = fitting({ locale, reference, catalog: flattenCatalog(upstream) })
  return { messages: nest(new Map([...theirs.kept, ...own.kept])), outdated: own.outdated }
}

/**
 * What is wrong with a Sahife catalog on its own: broken syntax, a missing plural form, an em dash.
 * Each message is its own reference, so an upstream change to the English source never shows here.
 */
export function findBrokenMessages({ locale, translation }) {
  const catalog = flattenCatalog(translation)
  const errors = validateCatalogs({
    catalogs: new Map([
      ['en', catalog],
      [locale, catalog],
    ]),
  })
  // As its own reference, a message that does not parse at all is reported against `en`.
  const own = errors.map((error) => error.replace(/^en: invalid ICU syntax/, `${locale}: invalid ICU syntax`))
  return [...new Set(own)].filter((error) => error.startsWith(`${locale}:`))
}
