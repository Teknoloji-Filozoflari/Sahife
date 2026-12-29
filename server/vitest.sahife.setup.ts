import { vi } from 'vitest';

// Tests that come from upstream assert upstream's name, languages and translations. With those back in
// place here they merge unchanged; Sahife's own tests say `vi.unmock` for these files.
vi.mock('./src/common/brand', () => ({ APP_NAME: 'BookOrbit', UPSTREAM_NAME: 'BookOrbit' }));
vi.mock('./src/common/i18n/sahife-server-messages', () => ({ sahifeMessages: <T>(locale: string, read: (locale: string) => T): T => read(locale) }));
vi.mock('../packages/types/src/sahife-locales', () => ({ SAHIFE_LOCALES: [], SAHIFE_LOCALE_LABELS: {}, SAHIFE_LOCALE_DIRECTIONS: {} }));
