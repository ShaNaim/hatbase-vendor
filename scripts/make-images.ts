/**
 * Draws the seed images: simple original illustrations (SVG, rendered to webp
 * by sharp). Deterministic: the same specs give the same files. Nothing is
 * downloaded, so there is nothing to license.
 *
 *   pnpm make:images           writes .cache/images/*.webp (git-ignored)
 *   pnpm make:images --preview writes a contact sheet to .cache/images/_sheet.png
 */
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { drawShape, type ShapeName } from './lib/shapes'
import { COLORS, PALETTES, shade, stitchLine, type Palette } from './lib/svg'

export const IMAGE_DIR = path.resolve('.cache/images')

export type ImageSpec = {
  /** File name, also the upload's `originalName`: re-runs match uploads by it. */
  file: string
  width: number
  height: number
  svg: string
}

export type ProductImageSpec = {
  shape: ShapeName
  palette: keyof typeof PALETTES
  view?: 0 | 1 | 2
}

function wrap(width: number, height: number, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`
}

/** A product picture: the object on a soft backdrop. Views 1 and 2 change the backdrop and framing. */
export function productSvg(spec: ProductImageSpec, seed: string): string {
  const p: Palette = PALETTES[spec.palette] as Palette
  const view = spec.view ?? 0
  const id = `g${seed.replace(/[^a-z0-9]/gi, '').slice(0, 12)}`
  const size = 1200
  let backdrop: string
  let transform: string
  if (view === 0) {
    backdrop = `<defs><radialGradient id="${id}bg" cx="0.5" cy="0.4" r="0.8"><stop offset="0" stop-color="${p.bg1}"/><stop offset="1" stop-color="${p.bg2}"/></radialGradient></defs>
      <rect width="${size}" height="${size}" fill="url(#${id}bg)"/>`
    transform = 'translate(600 610) scale(1.55) translate(-300 -300)'
  } else if (view === 1) {
    // Close, on a shelf.
    backdrop = `<defs><linearGradient id="${id}bg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${shade(p.bg2, 0.2)}"/><stop offset="0.74" stop-color="${p.bg2}"/><stop offset="0.74" stop-color="${shade(COLORS.straw, 0.1)}"/><stop offset="1" stop-color="${shade(COLORS.straw, -0.18)}"/></linearGradient></defs>
      <rect width="${size}" height="${size}" fill="url(#${id}bg)"/>
      ${stitchLine(0, 888, size, 888, shade(COLORS.straw, -0.35), 14, 12, 3)}`
    transform = `translate(560 700) scale(${spec.shape === 'runner' ? 1.6 : 2.05}) translate(-300 -300)`
  } else {
    // Dark backdrop with a stitched border.
    backdrop = `<rect width="${size}" height="${size}" fill="${COLORS.deepIndigo}"/>
      <rect x="40" y="40" width="${size - 80}" height="${size - 80}" fill="none" stroke="${COLORS.sand}" stroke-width="4" stroke-dasharray="16 12" opacity="0.7"/>
      <circle cx="600" cy="560" r="400" fill="${COLORS.indigo}" opacity="0.55"/>`
    transform = 'translate(600 600) scale(1.4) translate(-300 -300)'
  }
  return wrap(
    size,
    size,
    `${backdrop}<g transform="${transform}">${drawShape(spec.shape, p, id)}</g>`,
  )
}

const brandMark = (size: number, bg: string, fg: string, accent: string) =>
  `<rect width="${size}" height="${size}" fill="${bg}"/>
   <g transform="translate(${size / 2} ${size / 2}) scale(${size / 600}) translate(-300 -300)">
     <path d="M 205 160 C 120 230 110 400 210 468 L 390 468 C 490 400 480 230 395 160 Z" fill="${fg}"/>
     <ellipse cx="300" cy="160" rx="97" ry="24" fill="${accent}"/>
     ${stitchLine(150, 320, 450, 320, bg, 22, 14, 10)}
     ${stitchLine(170, 390, 430, 390, bg, 22, 14, 10)}
   </g>`

/** Brand images: logo, favicon, banner and the social card. */
export function brandSpecs(): ImageSpec[] {
  const logo = wrap(512, 512, brandMark(512, COLORS.cotton, COLORS.terracotta, COLORS.dark))
  const favicon = wrap(256, 256, brandMark(256, COLORS.terracotta, COLORS.cotton, COLORS.dark))
  const banner = wrap(
    1600,
    600,
    `<defs><linearGradient id="bn" x1="0" x2="1"><stop offset="0" stop-color="${COLORS.jute}"/><stop offset="1" stop-color="${COLORS.sand}"/></linearGradient></defs>
     <rect width="1600" height="600" fill="url(#bn)"/>
     <g transform="translate(250 330) scale(0.75) translate(-300 -300)">${drawShape('pot', PALETTES.terracotta as Palette, 'bp')}</g>
     <g transform="translate(560 360) scale(0.62) translate(-300 -300)">${drawShape('vase', PALETTES.rust as Palette, 'bv')}</g>
     <g transform="translate(900 380) scale(0.66) translate(-300 -300)">${drawShape('basket', PALETTES.jute as Palette, 'bb')}</g>
     <g transform="translate(1250 340) scale(0.7) translate(-300 -300)">${drawShape('cushion', PALETTES.indigo as Palette, 'bc')}</g>
     <g transform="translate(1480 400) scale(0.45) translate(-300 -300)">${drawShape('diya', PALETTES.rust as Palette, 'bd')}</g>
     ${stitchLine(0, 560, 1600, 560, COLORS.indigo, 18, 12, 5)}
     ${stitchLine(0, 40, 1600, 40, COLORS.indigo, 18, 12, 5)}`,
  )
  const og = wrap(
    1200,
    630,
    `<rect width="1200" height="630" fill="${COLORS.deepIndigo}"/>
     <rect x="24" y="24" width="1152" height="582" fill="none" stroke="${COLORS.sand}" stroke-width="3" stroke-dasharray="14 10"/>
     <g transform="translate(300 330) scale(0.9) translate(-300 -300)">${drawShape('pot', PALETTES.terracotta as Palette, 'op')}</g>
     <g transform="translate(560 360) scale(0.55) translate(-300 -300)">${drawShape('diya', PALETTES.rust as Palette, 'od')}</g>
     <g transform="translate(880 340) scale(0.75) translate(-300 -300)">${drawShape('quilt', PALETTES.rose as Palette, 'oq')}</g>
     <g transform="translate(1080 400) scale(0.45) translate(-300 -300)">${drawShape('basket', PALETTES.jute as Palette, 'ob')}</g>`,
  )
  return [
    { file: 'brand-logo.webp', width: 512, height: 512, svg: logo },
    { file: 'brand-favicon.webp', width: 256, height: 256, svg: favicon },
    { file: 'brand-banner.webp', width: 1600, height: 600, svg: banner },
    { file: 'brand-og.webp', width: 1200, height: 630, svg: og },
  ]
}

export async function renderImage(spec: ImageSpec): Promise<Buffer> {
  return sharp(Buffer.from(spec.svg), { density: 96 })
    .resize(spec.width, spec.height)
    .webp({ quality: 82, effort: 4 })
    .toBuffer()
}

export async function writeImages(specs: ImageSpec[], dir = IMAGE_DIR): Promise<string[]> {
  await mkdir(dir, { recursive: true })
  const written: string[] = []
  for (const spec of specs) {
    await writeFile(path.join(dir, spec.file), await renderImage(spec))
    written.push(spec.file)
  }
  return written
}

async function main() {
  const { allImageSpecs } = await import('./catalog/images')
  const specs = allImageSpecs()
  if (process.argv.includes('--preview')) {
    await mkdir(IMAGE_DIR, { recursive: true })
    const cell = 300
    const cols = 8
    const items = await Promise.all(
      specs.map(async (s, i) => ({
        input: await sharp(Buffer.from(s.svg))
          .resize(cell, Math.round((cell * s.height) / s.width), { fit: 'cover' })
          .png()
          .toBuffer(),
        left: (i % cols) * cell,
        top: Math.floor(i / cols) * cell,
      })),
    )
    const rows = Math.ceil(specs.length / cols)
    await sharp({
      create: { width: cols * cell, height: rows * cell, channels: 3, background: '#ffffff' },
    })
      .composite(items)
      .png()
      .toFile(path.join(IMAGE_DIR, '_sheet.png'))
    console.log(`Wrote ${path.join(IMAGE_DIR, '_sheet.png')}`)
    return
  }
  const files = await writeImages(specs)
  console.log(`Wrote ${files.length} images to ${IMAGE_DIR}`)
}

if (process.argv[1]?.endsWith('make-images.ts')) void main()
