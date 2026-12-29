import { existsSync, readFileSync } from 'fs';
import { join } from 'path';

export type Catalog = { [key: string]: string | Catalog };

function isTree(value: unknown): value is Catalog {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function overlay(base: Catalog, own: Catalog): Catalog {
  const merged: Catalog = { ...base };
  for (const [key, value] of Object.entries(own)) {
    const current = merged[key];
    if (typeof value !== 'string') merged[key] = overlay(isTree(current) ? current : {}, value);
    else if (value.trim().length > 0) merged[key] = value;
  }
  return merged;
}

/**
 * Upstream's server text for a language with Sahife's own translation over it. Sahife keeps its
 * catalogs in a folder of their own so that upstream's stay as Crowdin writes them.
 */
export function withSahifeText(directory: string | undefined, locale: string, namespace: string, upstream: Catalog): Catalog {
  const file = directory ? join(directory, 'sahife', `${locale}.json`) : null;
  if (!file || !existsSync(file)) return upstream;
  try {
    const own = (JSON.parse(readFileSync(file, 'utf8')) as Catalog)[namespace];
    return isTree(own) ? overlay(upstream, own) : upstream;
  } catch {
    return upstream;
  }
}
