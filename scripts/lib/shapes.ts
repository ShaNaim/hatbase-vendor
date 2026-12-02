import { shade, shadow, stitchLine, volume, type Palette } from './svg'

/**
 * Original, simple illustrations of the things Mati & Moni sells. Each shape is
 * drawn in a 600 x 600 box, centred, with the ground at about y = 470. They are
 * flat shapes with a little volume from gradients: enough to tell a pot from a
 * basket in a product grid, not a photo.
 */
export type ShapeName =
  | 'pot'
  | 'planter'
  | 'jar'
  | 'mug'
  | 'plate'
  | 'bowl'
  | 'diya'
  | 'vase'
  | 'basket'
  | 'mat'
  | 'bag'
  | 'quilt'
  | 'cushion'
  | 'runner'
  | 'wallhanging'
  | 'coasters'

type Draw = (p: Palette, id: string) => string

const zigzag = (
  x0: number,
  x1: number,
  y: number,
  step: number,
  amp: number,
  color: string,
  w = 4,
) => {
  let d = `M ${x0} ${y}`
  let up = true
  for (let x = x0 + step; x <= x1 + 0.1; x += step) {
    d += ` L ${x} ${y + (up ? -amp : amp)}`
    up = !up
  }
  return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`
}

const draw: Record<ShapeName, Draw> = {
  pot: (p, id) => `
    <defs>${volume(id, p.main)}</defs>
    ${shadow(300, 478, 170, 22)}
    <path d="M 205 160 C 120 230 110 400 210 468 L 390 468 C 490 400 480 230 395 160 Z" fill="url(#${id})"/>
    <ellipse cx="300" cy="160" rx="97" ry="24" fill="${shade(p.main, -0.38)}"/>
    <ellipse cx="300" cy="156" rx="97" ry="24" fill="${shade(p.main, 0.1)}"/>
    <ellipse cx="300" cy="158" rx="76" ry="15" fill="${shade(p.main, -0.5)}"/>
    <path d="M 142 300 C 250 322 350 322 458 300 L 454 336 C 350 358 250 358 146 336 Z" fill="${p.accent}" opacity="0.9"/>
    ${zigzag(158, 442, 322, 28, 9, p.detail, 4)}
    <path d="M 205 170 C 150 250 150 380 205 440" fill="none" stroke="#fff" stroke-opacity="0.18" stroke-width="10" stroke-linecap="round"/>`,

  planter: (p, id) => `
    <defs>${volume(id, p.main)}</defs>
    ${shadow(300, 484, 180, 20)}
    <ellipse cx="300" cy="462" rx="150" ry="22" fill="${shade(p.main, -0.3)}"/>
    <path d="M 170 190 L 215 450 L 385 450 L 430 190 Z" fill="url(#${id})"/>
    <path d="M 160 170 L 440 170 L 436 214 L 164 214 Z" fill="${shade(p.main, 0.06)}"/>
    <ellipse cx="300" cy="170" rx="140" ry="18" fill="${shade(p.main, -0.45)}"/>
    <path d="M 300 160 C 270 90 230 80 205 96 C 240 98 262 120 300 160 Z M 300 160 C 330 80 370 70 400 88 C 362 96 336 124 300 160 Z M 300 160 C 296 100 300 60 308 40 C 322 80 316 120 300 160 Z" fill="#6b7a3a"/>
    ${stitchLine(178, 270, 421, 270, p.accent, 12, 9, 4)}
    ${stitchLine(190, 330, 410, 330, p.accent, 12, 9, 4)}`,

  jar: (p, id) => `
    <defs>${volume(id, p.main)}</defs>
    ${shadow(300, 480, 150, 20)}
    <path d="M 190 210 C 150 260 150 400 200 468 L 400 468 C 450 400 450 260 410 210 Z" fill="url(#${id})"/>
    <rect x="205" y="176" width="190" height="40" rx="10" fill="${shade(p.main, 0.1)}"/>
    <path d="M 215 176 C 240 120 360 120 385 176 Z" fill="${shade(p.main, -0.12)}"/>
    <circle cx="300" cy="118" r="20" fill="${p.accent}"/>
    <path d="M 160 320 L 440 320 L 436 356 L 164 356 Z" fill="${p.accent}" opacity="0.88"/>
    ${stitchLine(170, 338, 430, 338, p.detail, 10, 8, 3)}`,

  mug: (p, id) => `
    <defs>${volume(id, p.main)}</defs>
    ${shadow(290, 478, 140, 18)}
    <path d="M 395 230 C 490 220 500 360 392 378" fill="none" stroke="${shade(p.main, -0.22)}" stroke-width="30" stroke-linecap="round"/>
    <path d="M 395 230 C 478 224 486 350 392 372" fill="none" stroke="${shade(p.main, 0.08)}" stroke-width="12" stroke-linecap="round"/>
    <path d="M 175 190 L 190 450 C 192 470 400 470 402 450 L 410 190 Z" fill="url(#${id})"/>
    <ellipse cx="292" cy="190" rx="118" ry="22" fill="${shade(p.main, -0.45)}"/>
    <ellipse cx="292" cy="186" rx="118" ry="22" fill="${shade(p.main, 0.12)}"/>
    <ellipse cx="292" cy="190" rx="100" ry="15" fill="${shade(p.main, -0.55)}"/>
    <rect x="186" y="285" width="214" height="44" fill="${p.accent}" opacity="0.9"/>
    ${zigzag(192, 394, 307, 22, 8, p.detail, 3)}`,

  plate: (p, id) => `
    <defs><radialGradient id="${id}" cx="0.4" cy="0.35" r="0.8"><stop offset="0" stop-color="${shade(p.main, 0.2)}"/><stop offset="1" stop-color="${shade(p.main, -0.25)}"/></radialGradient></defs>
    ${shadow(300, 400, 235, 40, 0.2)}
    <ellipse cx="300" cy="350" rx="240" ry="150" fill="${shade(p.main, -0.3)}"/>
    <ellipse cx="300" cy="334" rx="240" ry="150" fill="url(#${id})"/>
    <ellipse cx="300" cy="338" rx="168" ry="100" fill="${shade(p.main, -0.12)}"/>
    <ellipse cx="300" cy="338" rx="150" ry="88" fill="none" stroke="${p.accent}" stroke-width="5" stroke-dasharray="14 10"/>
    <ellipse cx="300" cy="334" rx="210" ry="128" fill="none" stroke="${p.accent}" stroke-width="3" opacity="0.8"/>
    <circle cx="300" cy="336" r="24" fill="${p.accent}" opacity="0.9"/>`,

  bowl: (p, id) => `
    <defs>${volume(id, p.main)}</defs>
    ${shadow(300, 462, 190, 22)}
    <path d="M 90 230 C 100 410 200 462 300 462 C 400 462 500 410 510 230 Z" fill="url(#${id})"/>
    <ellipse cx="300" cy="230" rx="212" ry="38" fill="${shade(p.main, 0.12)}"/>
    <ellipse cx="300" cy="236" rx="190" ry="28" fill="${shade(p.main, -0.5)}"/>
    <path d="M 104 290 C 220 322 380 322 496 290" fill="none" stroke="${p.accent}" stroke-width="8"/>
    ${zigzag(130, 470, 340, 34, 9, p.detail, 4)}`,

  diya: (p, id) => `
    <defs>${volume(id, p.main)}</defs>
    ${shadow(300, 440, 190, 24)}
    <path d="M 120 330 C 120 420 210 450 300 450 C 390 450 480 420 480 330 C 440 360 360 372 300 372 C 240 372 160 360 120 330 Z" fill="url(#${id})"/>
    <ellipse cx="300" cy="332" rx="182" ry="50" fill="${shade(p.main, 0.1)}"/>
    <path d="M 480 330 C 520 318 545 300 556 280 C 540 330 520 352 484 360 Z" fill="${shade(p.main, -0.1)}"/>
    <ellipse cx="300" cy="336" rx="150" ry="34" fill="${shade(p.main, -0.5)}"/>
    <ellipse cx="300" cy="336" rx="60" ry="14" fill="${p.accent}" opacity="0.55"/>
    <path d="M 300 330 C 262 280 290 230 300 180 C 316 222 346 270 300 330 Z" fill="#f5b83d"/>
    <path d="M 300 326 C 282 292 296 262 300 236 C 310 262 322 292 300 326 Z" fill="#fff3c4"/>
    ${stitchLine(170, 396, 430, 396, p.accent, 9, 8, 3)}`,

  vase: (p, id) => `
    <defs>${volume(id, p.main)}</defs>
    ${shadow(300, 480, 130, 18)}
    <path d="M 262 90 L 338 90 C 336 150 328 190 350 230 C 440 300 430 440 372 470 L 228 470 C 170 440 160 300 250 230 C 272 190 264 150 262 90 Z" fill="url(#${id})"/>
    <ellipse cx="300" cy="90" rx="38" ry="9" fill="${shade(p.main, -0.5)}"/>
    <path d="M 190 340 C 260 370 340 370 410 340 L 414 372 C 340 402 260 402 186 372 Z" fill="${p.accent}" opacity="0.9"/>
    <circle cx="300" cy="372" r="9" fill="${p.detail}"/>
    <circle cx="260" cy="366" r="6" fill="${p.detail}"/>
    <circle cx="340" cy="366" r="6" fill="${p.detail}"/>
    <path d="M 246 270 C 200 340 205 420 240 452" fill="none" stroke="#fff" stroke-opacity="0.16" stroke-width="9" stroke-linecap="round"/>`,

  basket: (p, id) => `
    <defs>${volume(id, p.main)}<pattern id="${id}w" width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="22" height="22" fill="none"/><line x1="0" y1="0" x2="0" y2="22" stroke="${shade(p.main, -0.28)}" stroke-width="4"/><line x1="11" y1="0" x2="11" y2="22" stroke="${shade(p.main, 0.2)}" stroke-width="3"/></pattern></defs>
    ${shadow(300, 484, 190, 22)}
    <path d="M 150 150 C 150 40 450 40 450 150" fill="none" stroke="${shade(p.main, -0.25)}" stroke-width="22" stroke-linecap="round"/>
    <path d="M 110 210 L 160 462 C 165 478 435 478 440 462 L 490 210 Z" fill="url(#${id})"/>
    <path d="M 110 210 L 160 462 C 165 478 435 478 440 462 L 490 210 Z" fill="url(#${id}w)" opacity="0.8"/>
    <ellipse cx="300" cy="210" rx="190" ry="30" fill="${shade(p.main, -0.4)}"/>
    <path d="M 108 196 L 492 196 L 490 226 L 110 226 Z" fill="${p.accent}"/>
    <ellipse cx="300" cy="196" rx="192" ry="24" fill="${shade(p.accent, 0.12)}"/>
    ${stitchLine(124, 211, 476, 211, p.detail, 10, 9, 3)}`,

  mat: (p, id) => {
    const rings = [0, 1, 2, 3, 4, 5, 6, 7]
      .map((i) => {
        const r = 215 - i * 24
        const c = i % 3 === 1 ? p.accent : i % 2 ? shade(p.main, -0.14) : shade(p.main, 0.1)
        return `<ellipse cx="300" cy="${330 + (215 - r) * 0.04}" rx="${r}" ry="${r * 0.62}" fill="none" stroke="${c}" stroke-width="22"/>`
      })
      .join('')
    return `
    <defs><radialGradient id="${id}"><stop offset="0" stop-color="${shade(p.main, 0.15)}"/><stop offset="1" stop-color="${shade(p.main, -0.2)}"/></radialGradient></defs>
    ${shadow(300, 360, 240, 150, 0.22)}
    <ellipse cx="300" cy="336" rx="226" ry="140" fill="url(#${id})"/>
    ${rings}
    <ellipse cx="300" cy="334" rx="30" ry="18" fill="${p.accent}"/>`
  },

  bag: (p, id) => `
    <defs>${volume(id, p.main)}</defs>
    ${shadow(300, 484, 170, 20)}
    <path d="M 205 220 C 205 90 395 90 395 220" fill="none" stroke="${p.accent}" stroke-width="20" stroke-linecap="round"/>
    <path d="M 140 210 L 168 462 C 170 478 430 478 432 462 L 460 210 Z" fill="url(#${id})"/>
    <path d="M 140 210 L 460 210 L 456 246 L 144 246 Z" fill="${p.accent}"/>
    ${stitchLine(150, 228, 450, 228, p.detail, 10, 8, 3)}
    <path d="M 300 300 L 340 350 L 300 400 L 260 350 Z" fill="${p.accent}"/>
    <path d="M 300 322 L 322 350 L 300 378 L 278 350 Z" fill="${p.detail}"/>
    ${stitchLine(180, 430, 420, 430, p.accent, 9, 8, 3)}`,

  quilt: (p, id) => {
    const rows = [0, 1, 2, 3, 4, 5, 6]
      .map((i) =>
        stitchLine(
          120 + i * 6,
          188 + i * 40,
          480 - i * 6,
          188 + i * 40,
          i % 2 ? p.detail : p.accent,
          9,
          7,
          3,
        ),
      )
      .join('')
    return `
    <defs><linearGradient id="${id}" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="${shade(p.main, 0.1)}"/><stop offset="1" stop-color="${shade(p.main, -0.12)}"/></linearGradient></defs>
    ${shadow(300, 456, 220, 22, 0.18)}
    <path d="M 100 150 L 500 150 L 530 440 L 70 440 Z" fill="url(#${id})"/>
    <path d="M 100 150 L 500 150 L 530 440 L 70 440 Z" fill="none" stroke="${p.accent}" stroke-width="12" stroke-linejoin="round"/>
    <path d="M 124 176 L 476 176 L 500 414 L 100 414 Z" fill="none" stroke="${p.detail}" stroke-width="3" stroke-dasharray="10 8"/>
    ${rows}
    <path d="M 300 235 L 366 300 L 300 365 L 234 300 Z" fill="${p.accent}" opacity="0.92"/>
    <path d="M 300 262 L 340 300 L 300 338 L 260 300 Z" fill="${p.main}"/>
    <circle cx="300" cy="300" r="12" fill="${p.detail}"/>
    <path d="M 300 235 C 270 190 330 190 300 235 M 366 300 C 410 270 410 330 366 300 M 300 365 C 330 410 270 410 300 365 M 234 300 C 190 330 190 270 234 300" fill="${p.detail}" opacity="0.75"/>`
  },

  cushion: (p, id) => `
    <defs><radialGradient id="${id}" cx="0.4" cy="0.35" r="0.85"><stop offset="0" stop-color="${shade(p.main, 0.18)}"/><stop offset="1" stop-color="${shade(p.main, -0.2)}"/></radialGradient></defs>
    ${shadow(300, 478, 190, 20)}
    <path d="M 120 140 C 300 110 300 110 480 140 C 500 300 500 300 480 460 C 300 490 300 490 120 460 C 100 300 100 300 120 140 Z" fill="url(#${id})"/>
    <path d="M 160 180 C 300 160 300 160 440 180 C 452 300 452 300 440 420 C 300 440 300 440 160 420 C 148 300 148 300 160 180 Z" fill="none" stroke="${p.accent}" stroke-width="5" stroke-dasharray="11 8"/>
    <path d="M 300 220 C 340 250 350 300 300 330 C 250 300 260 250 300 220 Z" fill="${p.accent}"/>
    <path d="M 300 330 C 350 330 380 350 390 380 C 350 380 320 360 300 330 Z M 300 330 C 250 330 220 350 210 380 C 250 380 280 360 300 330 Z" fill="${p.detail}"/>
    <path d="M 300 250 C 316 266 316 290 300 306 C 284 290 284 266 300 250 Z" fill="${p.main}"/>
    ${stitchLine(190, 400, 410, 400, p.detail, 9, 8, 3)}`,

  runner: (p, id) => `
    <defs><linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${shade(p.main, 0.12)}"/><stop offset="1" stop-color="${shade(p.main, -0.14)}"/></linearGradient></defs>
    ${shadow(300, 400, 270, 28, 0.18)}
    <path d="M 40 270 L 560 270 L 580 400 L 20 400 Z" fill="url(#${id})"/>
    <path d="M 40 270 L 560 270 L 580 400 L 20 400 Z" fill="none" stroke="${p.accent}" stroke-width="8"/>
    ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25]
      .map(
        (i) =>
          `<line x1="${34 + i * 21}" y1="400" x2="${30 + i * 21.4}" y2="426" stroke="${p.accent}" stroke-width="4" stroke-linecap="round"/>`,
      )
      .join('')}
    ${[0, 1, 2, 3, 4, 5, 6]
      .map(
        (i) =>
          `<path d="M ${100 + i * 70} 300 l 24 34 l -24 34 l -24 -34 Z" fill="${i % 2 ? p.detail : p.accent}"/>`,
      )
      .join('')}
    ${stitchLine(60, 285, 540, 285, p.detail, 10, 8, 3)}`,

  wallhanging: (p, id) => `
    <defs>${volume(id, p.main)}</defs>
    <line x1="300" y1="40" x2="300" y2="96" stroke="${p.detail}" stroke-width="4"/>
    <rect x="130" y="96" width="340" height="18" rx="9" fill="${shade(p.accent, -0.2)}"/>
    ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
      .map((i) => {
        const x = 150 + i * 33
        const len = 250 + ((i * 53) % 90)
        return `<path d="M ${x} 114 C ${x - 10} ${114 + len / 2} ${x + 10} ${114 + len / 2} ${x} ${114 + len}" fill="none" stroke="${i % 3 ? p.main : shade(p.main, -0.25)}" stroke-width="15" stroke-linecap="round"/>`
      })
      .join('')}
    <path d="M 150 250 L 450 250 L 300 330 Z" fill="${p.accent}" opacity="0.92"/>
    <path d="M 190 250 L 410 250 L 300 308 Z" fill="${p.main}" opacity="0.85"/>
    <circle cx="300" cy="266" r="9" fill="${p.accent}"/>`,

  coasters: (p, id) => `
    <defs>${volume(id, p.main)}</defs>
    ${shadow(300, 440, 190, 30, 0.2)}
    ${[0, 1, 2]
      .map(
        (
          i,
        ) => `<ellipse cx="300" cy="${392 - i * 18}" rx="${170}" ry="${60}" fill="${shade(p.main, -0.32)}"/>
      <ellipse cx="300" cy="${384 - i * 18}" rx="${170}" ry="${60}" fill="${i % 2 ? shade(p.main, -0.06) : shade(p.main, 0.08)}"/>`,
      )
      .join('')}
    <ellipse cx="300" cy="330" rx="136" ry="44" fill="none" stroke="${p.accent}" stroke-width="5" stroke-dasharray="12 9"/>
    <ellipse cx="300" cy="330" rx="86" ry="27" fill="none" stroke="${p.detail}" stroke-width="4"/>
    <circle cx="300" cy="330" r="12" fill="${p.accent}"/>`,
}

export function drawShape(shape: ShapeName, palette: Palette, id: string): string {
  return draw[shape](palette, id)
}

export const SHAPE_NAMES = Object.keys(draw) as ShapeName[]
