import type { EngineInterface, Register, ThemeResult } from 'claude-code'

import type { SessionLook, SessionPattern } from '../types'
import {
  COLORS,
  DEFAULT_BRIGHTNESS,
  DEFAULT_OPACITY,
  DEFAULT_SPEED,
  FADES,
  SCENES,
  hexOf,
  isPaintable,
  lookFor,
  patternOf,
  sceneFor,
} from './looks'

const look = { plugin: 'session-colors', key: 'look' } as const

const OFF = new Set(['off', 'none', 'clear'])
const MOVE = new Set(['move', 'moving', 'drift', 'animate'])
const PATTERNS = new Set<SessionPattern['kind']>(['fade', 'stripes'])
const MOST_PATTERN_COLORS = 8
const PRESET_NAMES = Object.keys(FADES).join(', ')
const USAGE = [
  'Usage:',
  '/tint <color>: a color name or a hex code like #ff8800',
  '/tint fade <color> <color> [more colors]: solid colors that slowly fade from one to the next',
  '/tint stripes <color> <color> [more colors]: a striped gradient; add move to make it drift',
  `Either one also takes a preset: ${PRESET_NAMES}`,
  '/tint brightness <10-200>: how bright fade and stripes colors are (100 is normal)',
  '/tint opacity <0-100>: how solid the chat panel over fade and stripes is (0 is clear, 70 is the default)',
  '/tint speed <1-600>: seconds each color lasts in a fade or moving stripes (1 is fastest, 15 is the default)',
  '/tint list: every color name',
  '/tint off: back to the normal look',
].join('\n')

const FOOTER = 'Any hex code works too, like #ff8800. Use them with fade or stripes, or pick a preset.'

const LIST = [`Colors: ${Object.keys(COLORS).join(', ')}.`, `Presets: ${PRESET_NAMES}.`, FOOTER].join('\n')

type Setting = 'brightness' | 'opacity' | 'speed'

type Parsed = { look: SessionLook } | { text: string } | { setting: Setting; value: number | undefined }

const SETTINGS: Record<string, Setting> = {
  brightness: 'brightness',
  bright: 'brightness',
  opacity: 'opacity',
  speed: 'speed',
}

const RANGES: Record<Setting, readonly [number, number]> = { brightness: [10, 200], opacity: [0, 100], speed: [1, 600] }

const REFUSALS: Record<Setting, string> = {
  brightness: 'Brightness takes a number from 10 to 200.',
  opacity: 'Opacity takes a number from 0 to 100.',
  speed: 'Speed takes a whole number of seconds per color, from 1 to 600.',
}

const unknown = (word: string) => ({
  text: `"${word}" isn't a color I know. /tint list shows the names, or use a hex code like #ff8800.`,
})

const unreadable = (word: string) => ({ text: `The app can't keep text readable on ${word}. Try another color.` })

const isPattern = (word: string): word is SessionPattern['kind'] => PATTERNS.has(word as SessionPattern['kind'])

const parse = (args: string): Parsed => {
  const words = args.trim().toLowerCase().split(/\s+/).filter(word => word !== '')
  const isMoving = words.some(word => MOVE.has(word))
  const [first = '', ...rest] = words.filter(word => !MOVE.has(word))

  if (first === '' || first === 'help') {
    return { text: USAGE }
  }
  if (first === 'list') {
    return { text: LIST }
  }
  if (OFF.has(first)) {
    return { look: { color: null } }
  }
  const setting = Object.hasOwn(SETTINGS, first) ? SETTINGS[first] : undefined

  if (setting !== undefined) {
    const [amount] = rest

    if (amount === undefined) {
      return { setting, value: undefined }
    }
    const [low, high] = RANGES[setting]
    const shape = setting === 'speed' ? /^\d{1,3}s?$/ : /^\d{1,3}%?$/
    const number = shape.test(amount) ? parseInt(amount, 10) : Number.NaN

    if (rest.length > 1 || Number.isNaN(number) || number < low || number > high) {
      return { text: REFUSALS[setting] }
    }

    return { setting, value: number }
  }
  if (!isPattern(first)) {
    if (rest.length > 0) {
      return { text: USAGE }
    }
    const seed = hexOf(first)

    if (seed === undefined) {
      return unknown(first)
    }

    return isPaintable(seed) ? { look: { color: first } } : unreadable(first)
  }
  const [only] = rest
  const preset = rest.length === 1 && only !== undefined && Object.hasOwn(FADES, only) ? FADES[only] : undefined
  const colors = preset === undefined ? rest : [...preset]
  const stranger = colors.find(word => hexOf(word) === undefined)

  if (stranger !== undefined) {
    return unknown(stranger)
  }
  if (colors.length < 2) {
    return { text: `${first === 'fade' ? 'A fade needs' : 'Stripes need'} at least two colors, or a preset such as rainbow.` }
  }
  if (colors.length > MOST_PATTERN_COLORS) {
    return { text: `Use up to ${MOST_PATTERN_COLORS} colors.` }
  }
  const [lead = ''] = colors
  const seed = hexOf(lead)

  if (seed === undefined || !isPaintable(seed)) {
    return unreadable(lead)
  }

  return { look: { color: lead, pattern: { kind: first, colors, isMoving: first === 'fade' || isMoving } } }
}

const paint = async ($: EngineInterface, chosen: SessionLook): Promise<ThemeResult | undefined> => {
  try {
    const theme = lookFor(chosen)

    return theme === undefined ? await $.theme.clear() : await $.theme.set(theme)
  } catch (error) {
    $.ui.log(`session-colors: ${String(error)}`)

    return undefined
  }
}

const settingsOf = (current: SessionLook | undefined): Pick<SessionLook, Setting> => ({
  ...(current?.brightness === undefined ? {} : { brightness: current.brightness }),
  ...(current?.opacity === undefined ? {} : { opacity: current.opacity }),
  ...(current?.speed === undefined ? {} : { speed: current.speed }),
})

const SETTING_NAMES: Record<Setting, string> = { brightness: 'Brightness', opacity: 'Chat panel opacity', speed: 'Speed' }
const DEFAULTS: Record<Setting, number> = {
  brightness: DEFAULT_BRIGHTNESS,
  opacity: DEFAULT_OPACITY,
  speed: DEFAULT_SPEED,
}

const amountOf = (setting: Setting, value: number) =>
  setting === 'speed' ? `${value} ${value === 1 ? 'second' : 'seconds'} per color` : `${value}%`

const adjust = async (
  $: EngineInterface,
  current: SessionLook | undefined,
  setting: Setting,
  value: number | undefined,
): Promise<string> => {
  const name = SETTING_NAMES[setting]
  const [low, high] = RANGES[setting]

  if (value === undefined) {
    return `${name} is ${amountOf(setting, current?.[setting] ?? DEFAULTS[setting])}. Give a number from ${low} to ${high} to change it.`
  }
  const chosen: SessionLook = { ...(current ?? { color: null }), [setting]: value }
  await $.state.set(look, chosen, { lasts: 'transcript' })
  const said = `${name} set to ${amountOf(setting, value)}.`
  const pattern = chosen.color === null ? undefined : patternOf(chosen)

  if (pattern === undefined || (setting === 'speed' && !pattern.isMoving)) {
    return `${said} It shows when a fade or ${setting === 'speed' ? 'moving ' : ''}stripes background is on.`
  }
  const shown = await paint($, chosen)

  return shown?.isDrawn === true ? said : `${said} Not drawn here${shown === undefined ? '' : `: ${shown.reason}`}.`
}

const describe = (chosen: SessionLook, shown: ThemeResult | undefined) => {
  if (chosen.color === null) {
    return 'Theme cleared.'
  }
  const pattern = chosen.pattern
  const what =
    pattern === undefined
      ? chosen.color
      : pattern.kind === 'fade'
        ? `a fade through ${pattern.colors.join(', ')}`
        : `${pattern.isMoving ? 'moving ' : ''}stripes of ${pattern.colors.join(', ')}`

  return shown?.isDrawn === true
    ? `Theme set to ${what}.`
    : `Theme set to ${what}, not drawn here${shown === undefined ? '' : `: ${shown.reason}`}.`
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'tint',
      description: 'Tint this session in a color, a fade or stripes',
      argumentHint: '<color> | fade <colors...> | stripes <colors...> [move] | list | off',
    })
    const { value } = await $.state.get(look)

    if (value?.color) {
      await paint($, value)
    }

    return next(e)
  })

  on('command.run', { command: 'tint' }, async ($, e) => {
    const parsed = parse(e.args)

    if ('text' in parsed) {
      return { text: parsed.text }
    }
    const { value: current } = await $.state.get(look)

    if ('setting' in parsed) {
      return { text: await adjust($, current, parsed.setting, parsed.value) }
    }
    const chosen: SessionLook = { ...parsed.look, ...settingsOf(current) }
    await $.state.set(look, chosen, { lasts: 'transcript' })
    const shown = await paint($, chosen)

    return { text: describe(chosen, shown) }
  })

  on('ui.render', { component: 'CommandOutput' }, ($, e, next) => {
    const [word = ''] = e.props.args.trim().toLowerCase().split(/\s+/)

    if (e.props.command !== 'tint' || e.props.isErrored || word !== 'list') {
      return next(e)
    }
    const { Box, Text } = $.ui.resolve(e)

    return (
      <Box flexDirection="column" gap={1}>
        <Text bold>Colors</Text>
        <Box flexDirection="row" flexWrap="wrap" columnGap={2}>
          {Object.entries(COLORS).map(([name, color]) => (
            <Box flexDirection="row" gap={1} width={14}>
              <Text color={color}>●</Text>
              <Text>{name}</Text>
            </Box>
          ))}
        </Box>
        <Text bold>Presets</Text>
        <Box flexDirection="column">
          {Object.entries(FADES).map(([name, colors]) => (
            <Box flexDirection="row" gap={1}>
              <Box flexDirection="row">
                {colors.map(one => (
                  <Text color={hexOf(one)}>●</Text>
                ))}
              </Box>
              <Text>{name}</Text>
            </Box>
          ))}
        </Box>
        <Text dimColor>{FOOTER}</Text>
      </Box>
    )
  })

  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    if (e.surface !== 'desktop' && e.surface !== 'mobile') {
      return next(e)
    }
    const ours = e.props.scene === SCENES.fade || e.props.scene === SCENES.stripes

    if (!ours || e.props.plugin !== 'session-colors') {
      return next(e)
    }
    const { value } = await $.state.get(look)
    const source = sceneFor(patternOf(value), value?.brightness, value?.speed)

    if (source === undefined) {
      return next(e)
    }
    const { Svg } = $.ui.resolve(e)

    return <Svg source={source} alt="The session's colors behind the conversation" />
  })
}
