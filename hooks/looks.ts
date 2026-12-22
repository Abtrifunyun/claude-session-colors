import type { ThemeSetArgs } from 'claude-code'

import type { SessionLook, SessionPattern } from '../types'
import { makeColors } from './make-colors.js'

export const COLORS: Record<string, string> = {
  red: '#d64545',
  crimson: '#c8102e',
  scarlet: '#e03c31',
  maroon: '#8b1e3f',
  ruby: '#b3123f',
  rose: '#e0457b',
  pink: '#e85d9e',
  hotpink: '#ff4fa3',
  blush: '#e7a0b4',
  magenta: '#d633c8',
  fuchsia: '#c026d3',
  plum: '#8e4585',
  purple: '#8a4fd6',
  violet: '#7c3aed',
  lavender: '#9d8cd9',
  lilac: '#b48fd8',
  indigo: '#4f46e5',
  navy: '#1e3a8a',
  blue: '#2f6fd6',
  royal: '#2b59c3',
  cobalt: '#0047ab',
  sky: '#38a3e0',
  azure: '#1e88e5',
  ice: '#8fc9e8',
  cyan: '#1ba3b8',
  aqua: '#1fc2d1',
  turquoise: '#20b2aa',
  teal: '#14857a',
  seafoam: '#5fbf9f',
  mint: '#3eb489',
  jade: '#00a86b',
  emerald: '#10a35c',
  green: '#2e9e5b',
  forest: '#2f6b3a',
  sage: '#8a9a5b',
  olive: '#7a7f2a',
  lime: '#7cc22e',
  chartreuse: '#8fc31f',
  lemon: '#e3c925',
  yellow: '#d4a017',
  gold: '#c9a227',
  mustard: '#c8a415',
  amber: '#e09b12',
  orange: '#e0761f',
  tangerine: '#f08a24',
  peach: '#f29b78',
  apricot: '#f0a868',
  coral: '#f0645a',
  salmon: '#e9746a',
  rust: '#b7410e',
  copper: '#b87333',
  bronze: '#a97142',
  brown: '#8b5a3c',
  chocolate: '#7b4a2a',
  mocha: '#7f5c48',
  tan: '#c19a6b',
  sand: '#c2a878',
  khaki: '#b5a66a',
  slate: '#5b6b7f',
  steel: '#4f6d8a',
  gray: '#7a7a7a',
  silver: '#9aa0a6',
  charcoal: '#3c4148',
  graphite: '#4b4f55',
}

const ALIASES: Record<string, string> = { grey: 'gray' }

export const FADES: Record<string, readonly string[]> = {
  rainbow: ['red', 'orange', 'yellow', 'green', 'blue', 'purple'],
  sunset: ['orange', 'coral', 'rose', 'purple'],
  ocean: ['navy', 'blue', 'cyan', 'teal'],
  aurora: ['emerald', 'teal', 'violet', 'magenta'],
  fire: ['maroon', 'red', 'orange', 'gold'],
  candy: ['pink', 'lavender', 'sky', 'mint'],
  woods: ['forest', 'olive', 'sage', 'emerald'],
}

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/

export const hexOf = (word: string): `#${string}` | undefined => {
  const name = word.toLowerCase()
  const known = Object.hasOwn(ALIASES, name) ? (ALIASES[name] ?? name) : name

  const named = Object.hasOwn(COLORS, known) ? COLORS[known] : undefined

  if (named !== undefined) {
    return `#${named.slice(1)}`
  }
  if (!HEX.test(name)) {
    return undefined
  }

  return `#${name.length === 4 ? [...name.slice(1)].map(digit => digit + digit).join('') : name.slice(1)}`
}

const hex = (n: number) => Math.round(n).toString(16).padStart(2, '0')

const channels = (color: string) => [1, 3, 5].map(at => parseInt(color.slice(at, at + 2), 16))

const mix = (base: string, seed: string, amount: number) => {
  const from = channels(base)
  const to = channels(seed)

  return `#${from.map((value, at) => hex(value + ((to[at] ?? value) - value) * amount)).join('')}`
}

export const paletteFor = (seed: string) =>
  makeColors({
    label: `Session ${seed}`,
    roles: { accent: seed },
    light: {
      gray: {
        anchors: {
          'surface-0': mix('#f6f6f6', seed, 0.1),
          'surface-1': mix('#f9f9f9', seed, 0.065),
          'surface-2': mix('#fdfdfd', seed, 0.04),
          'text-primary': mix('#161616', seed, 0.12),
          'text-secondary': mix('#3a3a3a', seed, 0.14),
          'text-muted': mix('#555555', seed, 0.14),
        },
      },
    },
    dark: {
      gray: {
        anchors: {
          'surface-0': mix('#141414', seed, 0.14),
          'surface-1': mix('#1a1a1a', seed, 0.14),
          'surface-2': mix('#202020', seed, 0.13),
          'surface-3': mix('#252525', seed, 0.12),
          'text-primary': mix('#f2f2f2', seed, 0.06),
          'text-secondary': mix('#cfcfcf', seed, 0.08),
          'text-muted': mix('#a8a8a8', seed, 0.1),
        },
      },
    },
  })

const palettes = new Map<string, ReturnType<typeof paletteFor>>()

const keptPalette = (seed: string) => {
  const kept = palettes.get(seed)

  if (kept !== undefined) {
    return kept
  }
  const made = paletteFor(seed)
  palettes.set(seed, made)

  return made
}

export const isPaintable = (seed: string): boolean => {
  try {
    return !keptPalette(seed).problems.some(line => line.startsWith("Desktop won't paint"))
  } catch {
    return false
  }
}

export const SCENES = { fade: 'session-colors-fade', stripes: 'session-colors-stripes' } as const

export const patternOf = (look: SessionLook | undefined): SessionPattern | undefined => {
  if (look?.pattern !== undefined) {
    return look.pattern
  }

  return look?.fade === undefined ? undefined : { kind: 'stripes', ...look.fade }
}

export const patternHexes = (pattern: SessionPattern | undefined): string[] =>
  (pattern?.colors ?? []).map(hexOf).filter((one): one is `#${string}` => one !== undefined)

export const DEFAULT_BRIGHTNESS = 100
export const DEFAULT_OPACITY = 70

export const shade = (color: string, brightness: number): `#${string}` => {
  if (brightness < 100) {
    return mix(color, '#000000', 1 - brightness / 100) as `#${string}`
  }

  return mix(color, '#ffffff', Math.min(1, (brightness - 100) / 100)) as `#${string}`
}

export const lookFor = (look: SessionLook): ThemeSetArgs | undefined => {
  const accent = look.color === null ? undefined : hexOf(look.color)

  if (accent === undefined) {
    return undefined
  }
  const colors = keptPalette(accent).theme
  const pattern = patternOf(look)

  if (pattern === undefined || patternHexes(pattern).length < 2) {
    return { colors }
  }
  const opacity = (look.opacity ?? DEFAULT_OPACITY) / 100

  return { colors, backdrop: { scene: SCENES[pattern.kind], glass: { blur: 0, opacity } } }
}

const HOLD_SECONDS = 15
const BLEND_SECONDS = 7
const FULL = 'width="160" height="100"'
const OPEN = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100" preserveAspectRatio="xMidYMid slice">'

const cycle = (name: string, property: string, colors: readonly string[]) => {
  const total = colors.length * HOLD_SECONDS
  const at = (seconds: number) => `${((seconds / total) * 100).toFixed(3)}%`
  const frames = colors
    .map((color, index) => {
      const start = index * HOLD_SECONDS

      return `${at(start)}{${property}:${color}}${at(start + HOLD_SECONDS - BLEND_SECONDS)}{${property}:${color}}`
    })
    .join('')

  return `@keyframes ${name}{${frames}100%{${property}:${colors[0]}}}`
}

const timing = (colors: readonly string[]) =>
  `animation-duration:${colors.length * HOLD_SECONDS}s;animation-timing-function:ease-in-out;animation-iteration-count:infinite`

export const sceneFor = (pattern: SessionPattern | undefined, brightness = DEFAULT_BRIGHTNESS): string | undefined => {
  const hexes = patternHexes(pattern).map(color => shade(color, brightness))

  if (pattern === undefined || hexes.length < 2) {
    return undefined
  }
  const [lead = ''] = hexes

  if (pattern.kind === 'fade') {
    const style = `.f{animation-name:f;${timing(hexes)}}${cycle('f', 'fill', hexes)}`

    return `${OPEN}<style>${style}</style><rect class="f" ${FULL} fill="${lead}"/></svg>`
  }
  const last = hexes.length - 1
  const stops = hexes
    .map((color, index) => {
      const drift = pattern.isMoving ? ` class="s d${index}"` : ''

      return `<stop${drift} offset="${(index / last).toFixed(3)}" stop-color="${color}"/>`
    })
    .join('')
  const gradient = `<linearGradient id="g" x1="0" y1="0" x2="1" y2="1">${stops}</linearGradient>`
  const rect = `<rect ${FULL} fill="url(#g)"/>`

  if (!pattern.isMoving) {
    return `${OPEN}<defs>${gradient}</defs>${rect}</svg>`
  }
  const delays = hexes.map((_, index) => `.d${index}{animation-delay:-${index * HOLD_SECONDS}s}`).join('')
  const style = `.s{animation-name:s;${timing(hexes)}}${delays}${cycle('s', 'stop-color', hexes)}`

  return `${OPEN}<defs>${gradient}</defs><style>${style}</style>${rect}</svg>`
}
