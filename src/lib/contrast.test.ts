import { readFileSync } from 'node:fs'
import path from 'node:path'

const css = readFileSync(path.join(import.meta.dirname, '../app/globals.css'), 'utf8')

function token(name: string): string {
  const match = css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})`))
  if (!match) throw new Error(`token --color-${name} not found in globals.css`)
  return match[1] as string
}

function channel(c: number): number {
  const s = c / 255
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  return (
    0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
  )
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

// [foreground token, background token, where it is used]
const TEXT_PAIRS: [string, string, string][] = [
  ['foreground', 'background', 'body text'],
  ['surface-foreground', 'surface', 'text on cards'],
  ['foreground', 'surface', 'body text on jute'],
  ['muted-foreground', 'background', 'secondary text'],
  ['muted-foreground', 'surface', 'secondary text on cards'],
  ['primary-foreground', 'primary', 'primary button'],
  ['primary-foreground', 'primary-hover', 'primary button, hover'],
  ['primary', 'background', 'terracotta text and eyebrows'],
  ['primary', 'surface', 'terracotta text on cards'],
  ['accent', 'background', 'links'],
  ['accent', 'surface', 'links on cards'],
  ['accent-foreground', 'accent', 'indigo button'],
  ['footer-foreground', 'footer', 'footer text'],
  ['footer-muted', 'footer', 'footer secondary text'],
  ['destructive', 'background', 'error text'],
]

describe('colour contrast (WCAG AA)', () => {
  it.each(TEXT_PAIRS)('%s on %s is at least 4.5:1 (%s)', (fg, bg) => {
    expect(contrast(token(fg), token(bg))).toBeGreaterThanOrEqual(4.5)
  })

  it('focus ring is at least 3:1 against the page and the cards', () => {
    expect(contrast(token('ring'), token('background'))).toBeGreaterThanOrEqual(3)
    expect(contrast(token('ring'), token('surface'))).toBeGreaterThanOrEqual(3)
  })

  it('computes known ratios correctly', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 0)
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 1)
  })
})
