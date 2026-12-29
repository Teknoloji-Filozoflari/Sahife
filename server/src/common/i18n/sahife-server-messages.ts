import { IntlMessageFormat } from 'intl-messageformat';
import { DEFAULT_LOCALE, isIcuPluralMessage, type Locale } from '@bookorbit/types';

import { APP_NAME, UPSTREAM_NAME } from '../brand';
import { overlay, type Catalog } from './sahife-server-text';

/** Reads the branches the server needs from a language's catalog, in upstream's folder or one inside it. */
type ReadCatalog = (locale: Locale, folder?: string) => Catalog;

/**
 * The messages whole sentences are made of, with Sahife's translation over upstream's and Sahife's
 * name in them. The web build drops translations that no longer fit the English source; the server
 * reads the files as they are, so it leaves those out here and upstream's text or English shows.
 */
export function sahifeMessages(locale: Locale, read: ReadCatalog): Catalog {
  const own = read(locale, 'sahife');
  if (Object.keys(own).length === 0) return branded(read(locale));
  return branded(overlay(read(locale), fitting(own, read(DEFAULT_LOCALE))));
}

function fitting(own: Catalog, english: Catalog): Catalog {
  const kept: Catalog = {};
  for (const [key, value] of Object.entries(own)) {
    const source = Object.hasOwn(english, key) ? english[key] : undefined;
    if (typeof value === 'string') {
      if (typeof source === 'string' && placeholders(value) === placeholders(source)) kept[key] = value;
    } else if (typeof source === 'object') {
      kept[key] = fitting(value, source);
    }
  }
  return kept;
}

/** The names of the values a message takes, as one comparable text. Null when it cannot be read. */
function placeholders(message: string): string | null {
  const names = new Set<string>();
  if (isIcuPluralMessage(message)) {
    try {
      collect(new IntlMessageFormat(message, DEFAULT_LOCALE).getAst(), names);
    } catch {
      return null;
    }
  } else {
    for (const [, name] of message.matchAll(/\{\s*([\w-]+)\s*\}/g)) names.add(name);
  }
  return [...names].sort().join();
}

type Element = ReturnType<IntlMessageFormat['getAst']>[number];

function collect(elements: Element[], names: Set<string>): void {
  for (const element of elements) {
    // Everything but plain text and the `#` of a plural takes a value.
    if ('value' in element && Number(element.type) !== 0) names.add(element.value);
    if ('options' in element) for (const option of Object.values(element.options)) collect(option.value, names);
    if ('children' in element) collect(element.children, names);
  }
}

function branded(tree: Catalog): Catalog {
  return Object.fromEntries(
    Object.entries(tree).map(([key, value]) => [key, typeof value === 'string' ? value.replaceAll(UPSTREAM_NAME, APP_NAME) : branded(value)]),
  );
}
