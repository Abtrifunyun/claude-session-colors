import type { On, ThemeSetArgs } from 'claude-code'
import type { Engine } from 'claude-code/testing'
import { expect, test } from 'claude-code/testing'

import { COLORS, FADES, SCENES, hexOf, isPaintable, paletteFor, shade } from '../hooks/looks'

const typed = (args: string) => ({
  command: 'tint',
  args,
  origin: { kind: 'composer' },
  presentation: { isFullscreen: false, columns: 80 },
}) as const

const START = { cwd: '/', surface: 'desktop', isInteractive: true } as const

const BACKDROP = {
  plugin: 'session-colors',
  component: 'Backdrop',
  props: { scene: SCENES.fade, plugin: 'session-colors', glass: { blur: 16, opacity: 0.7 } },
} as const

const world = (on: On) => {
  const seen = { registered: [] as string[], sets: [] as ThemeSetArgs[], clears: 0, kept: [] as unknown[] }

  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('state.set', (_, e, next) => {
    seen.kept.push(e.value)

    return next(e)
  })
  on('command.register', (_, e) => {
    seen.registered.push(e.name)

    return { value: { command: e.name } }
  })
  on('theme.set', (_, e) => {
    seen.sets.push(e)

    return { value: { isDrawn: true, requestId: 'theme' } }
  })
  on('theme.clear', () => {
    seen.clears += 1

    return { value: { isDrawn: false, reason: 'cleared' } }
  })

  return seen
}

test('named colors, hex codes, a change and off', async ($, on) => {
  const seen = world(on)

  await $.session.start(START)
  expect(seen.registered).toEqual(['tint'])
  expect(seen.sets).toHaveLength(0)

  expect((await $.command.run(typed('green'))).text).toBe('Theme set to green.')
  expect(seen.sets[0]).toEqual({ colors: paletteFor('#2e9e5b').theme })

  expect((await $.command.run(typed('HotPink'))).text).toBe('Theme set to hotpink.')
  expect(seen.sets[1]?.colors).toEqual(paletteFor('#ff4fa3').theme)

  expect((await $.command.run(typed('#f80'))).text).toBe('Theme set to #f80.')
  expect(seen.sets[2]?.colors).toEqual(paletteFor('#ff8800').theme)

  expect((await $.command.run(typed('grey'))).text).toBe('Theme set to grey.')
  expect(seen.sets[3]?.colors).toEqual(paletteFor('#7a7a7a').theme)

  expect((await $.command.run(typed('off'))).text).toBe('Theme cleared.')
  expect(seen.clears).toBe(1)
  expect(seen.kept.at(-1)).toEqual({ color: null })
})

const sceneOf = async ($: Engine, scene: string) => {
  const ui = await $.ui.mount({ ...BACKDROP, surface: 'desktop', props: { ...BACKDROP.props, scene } })
  const source = String((await ui.find({ type: 'Svg' }))?.props.source)
  await ui.unmount()

  return source
}

test('a fade crossfades whole solid colors behind a frosted panel', async ($, on) => {
  const seen = world(on)

  const fade = await $.command.run(typed('fade blue purple'))

  expect(fade.text).toBe('Theme set to a fade through blue, purple.')
  expect(seen.sets[0]).toEqual({
    colors: paletteFor('#2f6fd6').theme,
    backdrop: { scene: SCENES.fade, glass: { blur: 0, opacity: 0.7 } },
  })
  expect(seen.kept.at(-1)).toEqual({
    color: 'blue',
    pattern: { kind: 'fade', colors: ['blue', 'purple'], isMoving: true },
  })

  for (const surface of ['desktop', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...BACKDROP, surface })
    const source = String((await ui.find({ type: 'Svg' }))?.props.source)

    expect(source).toContain('<rect class="f" width="160" height="100" fill="#2f6fd6"/>')
    expect(source).toContain('{fill:#8a4fd6}')
    expect(source).toContain('@keyframes f')
    expect(source).toContain('animation-duration:30s')
    expect(source.match(/<rect/g)).toHaveLength(1)
    expect(source).not.toContain('linearGradient')
    await ui.unmount()
  }
})

test('stripes stay still unless asked to move', async ($, on) => {
  const seen = world(on)

  const still = await $.command.run(typed('stripes cobalt forest rust'))
  expect(still.text).toBe('Theme set to stripes of cobalt, forest, rust.')
  expect(seen.sets[0]?.backdrop).toEqual({ scene: SCENES.stripes, glass: { blur: 0, opacity: 0.7 } })

  const quiet = await sceneOf($, SCENES.stripes)
  expect(quiet).toContain('<linearGradient id="g"')
  expect(quiet).not.toContain('<style>')
  expect(quiet).not.toContain('class=')

  const moving = await $.command.run(typed('move stripes rainbow'))
  expect(moving.text).toBe('Theme set to moving stripes of red, orange, yellow, green, blue, purple.')

  const drifting = await sceneOf($, SCENES.stripes)
  for (const name of FADES.rainbow ?? []) {
    expect(drifting).toContain(hexOf(name))
  }
  expect(drifting).toContain('<stop class="s d5"')
  expect(drifting).toContain('.d5{animation-delay:-75s}')
  expect(drifting).toContain('@keyframes s')
  expect(drifting).toContain('animation-duration:90s')
  expect(drifting.match(/<rect/g)).toHaveLength(1)
})

test('move can come anywhere, and a fade always moves', async ($, on) => {
  const seen = world(on)

  expect((await $.command.run(typed('move fade cobalt forest'))).text).toBe('Theme set to a fade through cobalt, forest.')
  expect((await $.command.run(typed('fade cobalt forest move'))).text).toBe('Theme set to a fade through cobalt, forest.')
  expect((await $.command.run(typed('stripes move ocean'))).text).toBe('Theme set to moving stripes of navy, blue, cyan, teal.')
  expect(seen.sets).toHaveLength(3)
})

test('a fade the earlier version stored comes back as stripes', async ($, on) => {
  const seen = world(on)
  on('state.get', () => ({
    value: { value: { color: 'blue', fade: { colors: ['blue', 'purple'], isMoving: true } }, version: 1 },
  }))

  await $.session.start(START)

  expect(seen.sets[0]?.backdrop).toEqual({ scene: SCENES.stripes, glass: { blur: 0, opacity: 0.7 } })
  const source = await sceneOf($, SCENES.stripes)
  expect(source).toContain('<stop class="s d1"')
  expect(source).toContain('@keyframes s')
})

test("another plugin's backdrop is left alone", async ($, on) => {
  world(on)
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)

    return <Text>engine</Text>
  })

  await $.command.run(typed('fade ocean move'))
  const ui = await $.ui.mount({
    ...BACKDROP,
    surface: 'desktop',
    props: { ...BACKDROP.props, plugin: 'other', scene: 'lagoon' },
  })

  expect((await ui.find({ type: 'Text' }))?.text).toBe('engine')
  await ui.unmount()
})

test('a mistake changes nothing and says why', async ($, on) => {
  const seen = world(on)
  const said = async (args: string) => (await $.command.run(typed(args))).text

  expect(await said('pinkish')).toContain('"pinkish" isn\'t a color I know')
  expect(await said('constructor')).toContain('"constructor" isn\'t a color I know')
  expect(await said('#12')).toContain('"#12" isn\'t a color I know')
  expect(await said('fade blue')).toBe('A fade needs at least two colors, or a preset such as rainbow.')
  expect(await said('fade constructor')).toContain('"constructor" isn\'t a color I know')
  expect(await said('fade blue nope')).toContain('"nope" isn\'t a color I know')
  expect(await said('fade red orange yellow green blue purple pink teal gold')).toBe('Use up to 8 colors.')
  expect(await said('stripes blue')).toBe('Stripes need at least two colors, or a preset such as rainbow.')
  expect(await said('green blue')).toContain('Usage:')
  expect(await said('')).toContain('Usage:')

  const list = await said('list')
  expect(list).toContain('Colors: red, crimson')
  expect(list).toContain('hotpink')
  expect(list).toContain('Presets: rainbow, sunset')

  expect(seen.sets).toHaveLength(0)
  expect(seen.clears).toBe(0)
  expect(seen.kept).toHaveLength(0)
})

test('a reload puts the fade back and clears nothing', async ($, on) => {
  const seen = world(on)

  await $.command.run(typed('fade sunset'))
  await $.session.start(START)

  expect(seen.sets).toHaveLength(2)
  expect(seen.sets[1]).toEqual(seen.sets[0])
  expect(seen.clears).toBe(0)
})

test('a color the earlier version stored still comes back', async ($, on) => {
  const seen = world(on)
  on('state.get', () => ({ value: { value: { color: 'green', isTitleSynced: true }, version: 1 } }))

  await $.session.start(START)

  expect(seen.sets).toEqual([{ colors: paletteFor('#2e9e5b').theme }])
})

test('every named color and preset passes the check Desktop paints by', () => {
  const unpainted = Object.entries(COLORS)
    .filter(([, seed]) => !isPaintable(seed))
    .map(([name]) => name)
  const strangers = Object.values(FADES)
    .flat()
    .filter(name => hexOf(name) === undefined)

  expect(unpainted).toEqual([])
  expect(strangers).toEqual([])
  expect(Object.keys(COLORS).length).toBeGreaterThan(60)
})

test('the list shows a dot in each color, on every surface', async ($, on) => {
  world(on)
  const listed = await $.command.run(typed('list'))

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({
      plugin: 'session-colors',
      surface,
      component: 'CommandOutput',
      props: { command: 'tint', args: 'list', text: listed.text ?? '', isErrored: false },
    })
    const dots = await ui.findAll({ type: 'Text', text: '●' })
    const fadeDots = Object.values(FADES).flat().length

    expect(dots).toHaveLength(Object.keys(COLORS).length + fadeDots)
    expect(dots[0]?.props.color).toBe(COLORS.red)
    expect(dots.map(dot => dot.props.color)).toContain(COLORS.hotpink)
    expect(await ui.find({ type: 'Text', text: 'hotpink' })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: 'rainbow' })).toBeDefined()
    await ui.unmount()
  }
})

test("another command's output is left alone", async ($, on) => {
  world(on)
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)

    return <Text>engine</Text>
  })

  for (const props of [
    { command: 'tint', args: 'green', text: 'Theme set to green.', isErrored: false },
    { command: 'cost', args: 'list', text: '$0.10', isErrored: false },
  ]) {
    const ui = await $.ui.mount({ plugin: 'session-colors', surface: 'desktop', component: 'CommandOutput', props })

    expect((await ui.find({ type: 'Text' }))?.text).toBe('engine')
    await ui.unmount()
  }
})

test('brightness and opacity change the background and keep through color changes', async ($, on) => {
  const seen = world(on)

  await $.command.run(typed('fade blue purple'))
  expect((await $.command.run(typed('brightness 60'))).text).toBe('Brightness set to 60%.')

  const dim = await sceneOf($, SCENES.fade)
  expect(dim).toContain(`fill="${shade('#2f6fd6', 60)}"`)
  expect(dim).toContain(`{fill:${shade('#8a4fd6', 60)}}`)
  expect(shade('#2f6fd6', 60)).toBe('#1c4380')

  expect((await $.command.run(typed('opacity 40%'))).text).toBe('Chat panel opacity set to 40%.')
  expect(seen.sets.at(-1)?.backdrop).toEqual({ scene: SCENES.fade, glass: { blur: 0, opacity: 0.4 } })

  await $.command.run(typed('stripes sunset'))
  expect(seen.sets.at(-1)?.backdrop).toEqual({ scene: SCENES.stripes, glass: { blur: 0, opacity: 0.4 } })
  expect(await sceneOf($, SCENES.stripes)).toContain(`stop-color="${shade('#e0761f', 60)}"`)

  expect((await $.command.run(typed('brightness'))).text).toBe('Brightness is 60%. Give a number from 10 to 200 to change it.')
  expect((await $.command.run(typed('brightness 150'))).text).toBe('Brightness set to 150%.')
  expect(shade('#2f6fd6', 150)).toBe('#97b7eb')
  expect(shade('#2f6fd6', 100)).toBe('#2f6fd6')
})

test('a setting with no background is saved, and a bad one changes nothing', async ($, on) => {
  const seen = world(on)
  const said = async (args: string) => (await $.command.run(typed(args))).text

  expect(await said('opacity 30')).toBe('Chat panel opacity set to 30%. It shows when a fade or stripes background is on.')
  expect(seen.sets).toHaveLength(0)
  expect(seen.clears).toBe(0)

  expect(await said('brightness 500')).toBe('Brightness takes a number from 10 to 200.')
  expect(await said('opacity lots')).toBe('Opacity takes a number from 0 to 100.')
  expect(await said('opacity 20 30')).toBe('Opacity takes a number from 0 to 100.')
  expect(seen.kept).toHaveLength(1)

  await $.command.run(typed('fade fire'))
  expect(seen.sets.at(-1)?.backdrop).toEqual({ scene: SCENES.fade, glass: { blur: 0, opacity: 0.3 } })
})

test('speed is the seconds each color lasts, and keeps through color changes', async ($, on) => {
  const seen = world(on)
  const said = async (args: string) => (await $.command.run(typed(args))).text

  await said('fade blue purple')
  const usual = await sceneOf($, SCENES.fade)
  expect(usual).toContain('animation-duration:30s')
  expect(usual).toContain('0.000%{fill:#2f6fd6}26.667%{fill:#2f6fd6}50.000%{fill:#8a4fd6}76.667%{fill:#8a4fd6}100%{fill:#2f6fd6}')

  expect(await said('speed')).toBe('Speed is 15 seconds per color. Give a number from 1 to 600 to change it.')
  expect(await said('speed 1')).toBe('Speed set to 1 second per color.')
  expect(await sceneOf($, SCENES.fade)).toBe(usual.replace('animation-duration:30s', 'animation-duration:2s'))
  expect(seen.sets).toHaveLength(2)

  expect(await said('speed 2s')).toBe('Speed set to 2 seconds per color.')
  expect(await sceneOf($, SCENES.fade)).toContain('animation-duration:4s')

  await said('stripes rainbow move')
  const drifting = await sceneOf($, SCENES.stripes)
  expect(drifting).toContain('animation-duration:12s')
  expect(drifting).toContain('.d5{animation-delay:-10s}')

  expect(await said('brightness 60')).toBe('Brightness set to 60%.')
  expect(seen.kept.at(-1)).toMatchObject({ speed: 2, brightness: 60 })

  expect(await said('stripes rainbow')).toBe('Theme set to stripes of red, orange, yellow, green, blue, purple.')
  expect(await said('speed 600')).toBe(
    'Speed set to 600 seconds per color. It shows when a fade or moving stripes background is on.',
  )
})

test('a bad speed changes nothing', async ($, on) => {
  const seen = world(on)

  for (const args of ['speed 0', 'speed 601', 'speed 1.5', 'speed -1', 'speed 50%', 'speed fast', 'speed 1 2']) {
    expect((await $.command.run(typed(args))).text).toBe('Speed takes a whole number of seconds per color, from 1 to 600.')
  }
  expect(seen.kept).toHaveLength(0)
  expect(seen.sets).toHaveLength(0)
})
