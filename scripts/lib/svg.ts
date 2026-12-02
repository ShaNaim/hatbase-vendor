/** Tiny helpers for drawing the seed images: colour maths and SVG fragments. */

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
}

const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)))

/** Mixes a colour toward white (amount > 0) or black (amount < 0), -1..1. */
export function shade(hex: string, amount: number): string {
  const target = amount >= 0 ? 255 : 0
  const a = Math.abs(amount)
  const [r, g, b] = hexToRgb(hex).map((c) => clamp(c + (target - c) * a)) as [
    number,
    number,
    number,
  ]
  return `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`
}

export type Palette = {
  /** Backdrop gradient. */
  bg1: string
  bg2: string
  /** Main material colour. */
  main: string
  /** Second colour for bands, motifs and handles. */
  accent: string
  /** A third, for small details. */
  detail: string
}

/** Earthy palette taken from the site's own colours (globals.css) plus a few natural dyes. */
export const COLORS = {
  cotton: '#fbf6ee',
  jute: '#f1e6d3',
  sand: '#e6d3b0',
  terracotta: '#a8431f',
  clay: '#c0623b',
  rust: '#8d3718',
  indigo: '#2c3a8c',
  deepIndigo: '#232d6b',
  dark: '#2e211b',
  gold: '#c9a15a',
  straw: '#d9b877',
  olive: '#6b7a3a',
  sage: '#9aa67c',
  rose: '#c97b63',
  saffron: '#d9a441',
  charcoal: '#3a3430',
} as const

export const PALETTES: Record<string, Palette> = {
  terracotta: {
    bg1: '#fbf6ee',
    bg2: '#ecd9bc',
    main: COLORS.clay,
    accent: COLORS.cotton,
    detail: COLORS.dark,
  },
  rust: {
    bg1: '#f6ecdc',
    bg2: '#e2c7a0',
    main: COLORS.terracotta,
    accent: COLORS.saffron,
    detail: COLORS.dark,
  },
  blackclay: {
    bg1: '#f3ebe0',
    bg2: '#d9c9b0',
    main: COLORS.charcoal,
    accent: COLORS.gold,
    detail: COLORS.cotton,
  },
  glaze: {
    bg1: '#f1efe6',
    bg2: '#d3d6bd',
    main: COLORS.indigo,
    accent: COLORS.cotton,
    detail: COLORS.sand,
  },
  sage: {
    bg1: '#f4f0e3',
    bg2: '#d8d9b8',
    main: COLORS.sage,
    accent: COLORS.cotton,
    detail: COLORS.olive,
  },
  jute: {
    bg1: '#fbf6ee',
    bg2: '#ead8b4',
    main: COLORS.straw,
    accent: COLORS.terracotta,
    detail: COLORS.dark,
  },
  jutedark: {
    bg1: '#f7eedd',
    bg2: '#dcc294',
    main: '#b88a44',
    accent: COLORS.indigo,
    detail: COLORS.cotton,
  },
  indigo: {
    bg1: '#f6f1e6',
    bg2: '#d5d6e6',
    main: COLORS.cotton,
    accent: COLORS.indigo,
    detail: COLORS.rose,
  },
  rose: {
    bg1: '#fbf3ea',
    bg2: '#efd2c4',
    main: COLORS.cotton,
    accent: COLORS.rose,
    detail: COLORS.deepIndigo,
  },
  saffron: {
    bg1: '#fcf5e4',
    bg2: '#f0d9a0',
    main: COLORS.cotton,
    accent: COLORS.saffron,
    detail: COLORS.terracotta,
  },
  olive: {
    bg1: '#f6f2e4',
    bg2: '#d9d9ae',
    main: COLORS.cotton,
    accent: COLORS.olive,
    detail: COLORS.terracotta,
  },
}

/** A cylinder-like horizontal gradient, light in the middle left, dark at the right edge. */
export function volume(id: string, color: string): string {
  return `<linearGradient id="${id}" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="${shade(color, -0.18)}"/><stop offset="0.3" stop-color="${shade(color, 0.22)}"/><stop offset="0.62" stop-color="${color}"/><stop offset="1" stop-color="${shade(color, -0.34)}"/></linearGradient>`
}

/** A row of running stitches along a straight line, the kantha motif. */
export function stitchLine(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  dash = 10,
  gap = 8,
  width = 3,
): string {
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-dasharray="${dash} ${gap}"/>`
}

export const shadow = (cx: number, cy: number, rx: number, ry: number, opacity = 0.22) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#2e211b" opacity="${opacity}"/>`
