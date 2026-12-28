import { describe, expect, it } from 'vitest'
import { SOURCE_REPOSITORY_URL, sourceCodeUrl } from '../brand'

describe('sourceCodeUrl', () => {
  it.each(['sha-1234567890ab', '1234567890ab'])('points %s at the exact commit', (version) => {
    expect(sourceCodeUrl(version)).toBe(`${SOURCE_REPOSITORY_URL}/tree/1234567890ab`)
  })

  it.each(['', 'dev', 'v3.14.0'])('falls back to the repository for "%s"', (version) => {
    expect(sourceCodeUrl(version)).toBe(SOURCE_REPOSITORY_URL)
  })
})
