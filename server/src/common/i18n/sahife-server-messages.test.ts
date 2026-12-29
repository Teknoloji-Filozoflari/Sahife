import { afterEach, describe, expect, it, vi } from 'vitest';

vi.unmock('../brand');
vi.unmock('./sahife-server-messages');

import type { Catalog } from './sahife-server-text';
import { sahifeMessages } from './sahife-server-messages';
import { resetServerMessages, serverMessages } from './server-messages';

const reading = (catalogs: Record<string, Catalog>) => (locale: string, folder?: string) => catalogs[folder ? `${folder}/${locale}` : locale] ?? {};

describe('sahifeMessages', () => {
  it("puts Sahife's translation over upstream's, and its name into both", () => {
    const read = reading({
      en: { a: 'Open BookOrbit', b: 'B', c: 'C {name}' },
      tr: { a: 'BookOrbit aç', b: 'BookOrbit B' },
      'sahife/tr': { a: "Sahife'yi aç", c: '{name} C' },
    });

    expect(sahifeMessages('tr', read)).toEqual({ a: "Sahife'yi aç", b: 'Sahife B', c: '{name} C' });
    expect(sahifeMessages('en', read)).toMatchObject({ a: 'Open Sahife' });
  });

  it('leaves out a translation that no longer fits the English source', () => {
    const read = reading({
      en: { renamed: 'Hi {name}', plural: '{count, plural, one {# of {total}} other {# of {total}}}', tree: { a: 'A' }, broken: 'Fine' },
      'sahife/az': {
        renamed: 'Salam {user}',
        plural: '{count, plural, one {# / {total}} other {# / {total}}}',
        tree: 'text',
        gone: 'Old',
        broken: '{count, plural, one {# {}',
      },
    });

    expect(sahifeMessages('az', read)).toEqual({ plural: '{count, plural, one {# / {total}} other {# / {total}}}' });
  });
});

describe("notification sentences in Sahife's languages", () => {
  afterEach(() => resetServerMessages());

  it.each(['az', 'kk', 'tk', 'tr', 'uz'] as const)('%s is translated and names Sahife', (locale) => {
    const key = 'notificationChannels.messages.test.title';

    expect(serverMessages('en').t(key)).toBe('Test message from Sahife');
    expect(serverMessages(locale).t(key)).toContain('Sahife');
    expect(serverMessages(locale).t(key)).not.toBe(serverMessages('en').t(key));
  });
});
