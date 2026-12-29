import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { withSahifeText } from './sahife-server-text';
import { resetServerTextCache, serverText } from './server-text';

describe('withSahifeText', () => {
  let directory: string;

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), 'sahife-text-'));
    mkdirSync(join(directory, 'sahife'));
  });

  afterEach(() => rmSync(directory, { recursive: true, force: true }));

  const write = (text: string) => writeFileSync(join(directory, 'sahife', 'tr.json'), text);

  it("puts Sahife's text over upstream's and keeps what only upstream has", () => {
    write(JSON.stringify({ serverText: { a: { name: 'Sahife', empty: ' ' } } }));

    expect(withSahifeText(directory, 'tr', 'serverText', { a: { name: 'Upstream', empty: 'Dolu', rest: 'Kalan' }, b: 'B' })).toEqual({
      a: { name: 'Sahife', empty: 'Dolu', rest: 'Kalan' },
      b: 'B',
    });
  });

  it("leaves upstream's text alone without a readable catalog", () => {
    const upstream = { a: 'A' };

    expect(withSahifeText(undefined, 'tr', 'serverText', upstream)).toBe(upstream);
    expect(withSahifeText(directory, 'tr', 'serverText', upstream)).toBe(upstream);
    write('{');
    expect(withSahifeText(directory, 'tr', 'serverText', upstream)).toBe(upstream);
  });
});

describe("the server's text in Sahife's languages", () => {
  afterEach(() => resetServerTextCache());

  it.each(['az', 'kk', 'tk', 'tr', 'uz'] as const)('%s is translated', (locale) => {
    expect(serverText(locale, 'achievementSecret.description', 'English')).not.toBe('English');
  });
});
