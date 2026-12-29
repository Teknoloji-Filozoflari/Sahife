/**
 * Sahife's own identity, kept in one place so the rest of the code can keep following upstream.
 * Sahife is a modified version of BookOrbit. ADDITIONAL_TERMS.md bars using that name or logo as our
 * branding, and requires the notices LegalNotices.vue shows.
 */
export const APP_NAME = 'Sahife'
export const SOURCE_REPOSITORY_URL = 'https://github.com/Teknoloji-Filozoflari/sahife'

export const UPSTREAM_NAME = 'BookOrbit'
export const UPSTREAM_REPOSITORY_URL = 'https://github.com/bookorbit/bookorbit'

/** Wording fixed by ADDITIONAL_TERMS.md section 3. Do not translate or rephrase it. */
export const MODIFIED_VERSION_NOTICE = 'This is a modified version of BookOrbit and is not an official BookOrbit release.'
/** When Sahife last changed BookOrbit, as section 3 requires. Update it with each round of changes. */
export const MODIFIED_ON = '2026-12-29'

const COMMIT_VERSION_PATTERN = /^(?:sha-)?([0-9a-f]{7,40})$/i

/** The source of the running build: its exact commit when the version names one, else the repository. */
export function sourceCodeUrl(version: string): string {
  const sha = COMMIT_VERSION_PATTERN.exec(version.trim())?.[1]
  return sha ? `${SOURCE_REPOSITORY_URL}/tree/${sha}` : SOURCE_REPOSITORY_URL
}
