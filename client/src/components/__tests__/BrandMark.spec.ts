import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { BRAND_COLORS, BRAND_MARK, BRAND_WORDMARK } from '@/lib/brand-mark'
import BrandMark from '../BrandMark.vue'
import BrandWordmark from '../BrandWordmark.vue'

const artwork = [...BRAND_MARK.pages, BRAND_MARK.turningPage]

describe('BrandMark', () => {
  it('draws every page at the asked size, hidden from assistive technology', () => {
    const svg = mount(BrandMark, { props: { size: 28 } }).get('svg')

    expect(svg.attributes()).toMatchObject({ width: '28', height: '28', 'aria-hidden': 'true' })
    expect(svg.findAll('path').map((path) => path.attributes('d'))).toEqual(artwork)
  })

  it('paints the brand colours in both modes', () => {
    const [page, , turningPage] = mount(BrandMark).findAll('path')

    expect(page!.classes()).toEqual([`fill-[${BRAND_COLORS.light.pages}]`, `dark:fill-[${BRAND_COLORS.dark.pages}]`])
    expect(turningPage!.classes()).toEqual([`fill-[${BRAND_COLORS.light.turningPage}]`, `dark:fill-[${BRAND_COLORS.dark.turningPage}]`])
  })

  it.each([
    ['favicon.svg', [BRAND_COLORS.light, BRAND_COLORS.dark]],
    ['pwa-icon-source.svg', [BRAND_COLORS.dark]],
  ])('matches the artwork in %s', (file, palettes) => {
    const source = readFileSync(resolve(process.cwd(), 'public', file), 'utf8')

    expect([...source.matchAll(/<path[^>]* d="([^"]+)"/g)].map(([, d]) => d)).toEqual(artwork)
    for (const { pages, turningPage } of palettes) {
      expect(source).toContain(pages)
      expect(source).toContain(turningPage)
    }
  })
})

describe('BrandWordmark', () => {
  it('keeps its proportions and puts the mark before the name', () => {
    const wrapper = mount(BrandWordmark, { props: { height: 20 } })
    const svg = wrapper.get('svg')

    expect(Number(svg.attributes('width')) / 20).toBeCloseTo(BRAND_WORDMARK.width / BRAND_WORDMARK.height, 1)
    expect(svg.attributes('aria-hidden')).toBe('true')
    expect(wrapper.getComponent(BrandMark).attributes('width')).toBe(String(BRAND_WORDMARK.markSize))
    expect(wrapper.findAll('path').at(-1)!.attributes('d')).toBe(BRAND_WORDMARK.name)
  })
})
