// Run the same recording with and without feedback. Look for the first
// warning, loss of grip and fall, then compare the rider and score.
async (page) => {
  const { mkdir, readFile, writeFile } = await import('node:fs/promises')
  const { captures } = JSON.parse(await readFile('../joints/poses.json', 'utf8'))
  // A crooked press skids at once. The second run holds a turn for
  // long enough to get a warning before the edge lets go.
  const rush = captures.find((c) => c.name === 'rush')
  const marks = { warning: 715, skid: 765, fall: 814 }
  const moves = Array.from({ length: marks.fall + 1 }, (_, i) => [i < 600 ? 0 : 1, 0, 0, 0.0083])
  const errors = [],
    checked = [],
    data = []
  const key = (k) => page.keyboard.press(k)
  const expect = (ok, what) => {
    if (!ok) errors.push(what)
  }
  const pauseFits = async (prefix) => {
    const layout = await page.evaluate(() => {
      const bad = []
      for (const el of document.querySelectorAll('#paused button, #paused a, #paused h2, #guide, #keys')) {
        const b = el.getBoundingClientRect()
        if (!b.width) continue
        const snowy = el.id === 'resume' ? parseFloat(getComputedStyle(el, '::before').top) : 0
        for (const id of ['full', 'sound']) {
          const a = document.getElementById(id)?.getBoundingClientRect()
          if (a?.height && b.right > a.left && b.left < a.right && b.top + snowy < a.bottom && b.bottom > a.top)
            bad.push([id, el.id || el.tagName])
        }
        if (
          (el.matches('button,a') && b.height < 44) ||
          b.left < 0 ||
          b.right > innerWidth ||
          b.top < 0 ||
          b.bottom > innerHeight
        )
          bad.push([el.id || el.tagName, b.top, b.height])
      }
      return bad
    })
    expect(!layout.length, prefix + ' hidden on pause ' + layout.join(', '))
  }
  const until = (fn, arg) => page.waitForFunction(fn, arg, { polling: 70, timeout: 8500 })
  const state = (name) => until((name) => document.getElementById('app').dataset.screen === name, name)
  const context = (name) => until((name) => window.japow.sound.ctx?.state === name, name)
  await mkdir('tools/shots', { recursive: true })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    const kind = location.hash.slice(1)
    window.pulses = []
    const send = (pulse) => {
      window.pulses.push(pulse)
      if (kind === 'blocked') throw Error('motor blocked')
      return kind !== 'refused'
    }
    Object.defineProperty(navigator, 'vibrate', { value: kind === 'absent' ? undefined : send })
    if (kind === 'absent') {
      window.AudioContext = window.webkitAudioContext = undefined
    }
    if (kind === 'blocked')
      window.AudioContext = class {
        constructor() {
          throw Error('device busy')
        }
      }
    if (kind === 'refused')
      Object.defineProperty(navigator, 'audioSession', {
        value: {
          set type(t) {
            throw Error('audio focus blocked')
          },
        },
      })
  })
  for (const [width, height, kind] of [
    [390, 844, 'active'],
    [844, 390, 'active'],
    [1440, 900, 'active'],
    [844, 280, 'active'],
    [390, 699, 'active'],
    [320, 568, 'active'],
    [568, 320, 'active'],
    [390, 844, 'absent'],
    [844, 390, 'blocked'],
    [1440, 900, 'refused'],
  ]) {
    const prefix = kind + '-' + width + 'x' + height
    await page.setViewportSize({ width, height })
    // Changing only a fragment can keep the previous ride and its stopped clock.
    await page.goto('http://localhost:4173/?practice&case=' + prefix + '#' + kind)
    await state('title')
    await key('Enter')
    await state('riding')
    await until(() => window.japow.game.hud.clock > 0.42)
    if (kind === 'active' || kind === 'refused') await context('running')
    await page.evaluate(
      async ({ moves, marks, rush }) => {
        const next = window.requestAnimationFrame.bind(window)
        window.requestAnimationFrame = () => 0
        await new Promise((resolve) => next(() => next(resolve)))
        const { game: g, begin, step, renderer: r, input, governor, U } = window.japow
        const { RIDING, E, FALL } = await import('/src/engine/module.ts')
        const take = input.take
        let at, rows, warning
        window.runTo = (name) => {
          const press = name === 'press'
          if (name === 'warning' || press) {
            begin(RIDING, 4242)
            window.pulses.length = 0
            rows = []
            at = 0
            warning = 0
          }
          const end = press ? rush.marks.fall : marks[name]
          try {
            while (at <= end) {
              const [steer, hold, flags, dt] = (press ? rush.moves : moves)[at]
              input.take = () => ({ steer, hold, flags })
              g.e.jp_elapsed(governor.timing, dt * 1000)
              step(dt)
              const h = g.hud
              if (!warning && h.wear > 0.55 && !h.skid) warning = at
              if (press && at === rush.marks.skid && !g.events.some(([e]) => e === E.skid))
                throw Error('lost press skid')
              if (at === warning || at === end) {
                rows.push([at, h.wear, h.skid, h.how, h.metres, h.score, ...g.uni.slice(U.rider, U.rider + 264)])
              }
              at++
            }
          } finally {
            input.take = take
          }
          r.draw(g, 0)
          if (name === 'warning') {
            if (warning !== marks.warning || g.hud.skid) throw Error('wrong warning ' + warning)
          } else {
            if (!g.events.some(([e]) => e === (name === 'skid' ? E.skid : E.crash)))
              throw Error('recording lost ' + name)
            if (name !== 'skid' && g.hud.how !== FALL.wash) throw Error('wrong fall')
          }
          if (press && warning) throw Error('false warning during press')
          return { rows, warning, pulses: window.pulses }
        }
      },
      { moves, marks, rush },
    )
    const play = async (name) => page.evaluate((name) => window.runTo(name), name)
    const shot = async (label) => {
      await page.screenshot({ path: 'tools/shots/feel-' + prefix + '-' + label + '.png' })
    }
    const noMotor = await play('press')
    const first = await play('warning')
    await shot('warning')
    await play('skid')
    await shot('edge')
    const on = await play('fall')
    expect(!noMotor.pulses.length && !first.pulses.length && !on.pulses.length, prefix + ' buzz before asking')
    await key('p')
    await state('paused')
    const switcher = page.locator('#vibration')
    const button = async (pressed) =>
      until(
        (pressed) => document.querySelector('#vibration')?.getAttribute('aria-pressed') === String(pressed),
        pressed,
      )
    if (kind === 'absent') {
      expect((await switcher.count()) === 0, prefix + ' no motor')
    } else {
      await button(false)
      await key('v')
      await button(true)
      const box = await switcher.boundingBox()
      expect(
        box?.width >= 44 && box.height >= 44 && box.y >= 0 && box.y + box.height <= height,
        prefix + ' switch hidden',
      )
      await switcher.focus()
      await key('Space')
      await button(false)
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
      await button(true)
    }
    if (kind === 'active') {
      await key('p')
      await state('riding')
      // The flip is lost before the rider touches down. The pulse
      // and both sounds should land with the first cloud of powder.
      const impact = await page.evaluate(async () => {
        const { game: g, begin, step, sound, input, governor, U } = window.japow
        const { E, JUMP, BACK, RIDING } = await import('/src/engine/module.ts')
        const take = input.take,
          event = sound.event
        const sounds = [],
          buzz = [],
          snow = [],
          falls = []
        begin(RIDING, 4242)
        window.pulses.length = 0
        let at = 0
        input.take = () => ({ steer: 0, hold: 0, flags: at === 172 ? JUMP | BACK : 0 })
        sound.event = function (code, a, b) {
          if (code === E.crash || code === E.land) sounds.push([code, at])
          event.call(this, code, a, b)
        }
        try {
          for (; at < 260; at++) {
            const count = window.pulses.length
            const dt = g.e.jp_elapsed(governor.timing, 1000 / 60)
            // The previous run ended in slow motion. Start the new one at normal speed.
            step(at < 172 ? 1 / 60 : dt, 1 / 60)
            if (g.events.some(([e]) => e === E.crash)) falls.push(at)
            if (g.hud.tumble && !snow.length && g.uni[U.misc] > 0.9) snow.push(at)
            if (window.pulses.length > count && Array.isArray(window.pulses.at(-1))) buzz.push(at)
          }
        } finally {
          input.take = take
          sound.event = event
        }
        return { falls, sounds, buzz, snow, land: E.land, crash: E.crash }
      })
      const { falls, sounds, buzz, snow, land, crash } = impact
      expect(
        falls.length === 1 &&
          snow.length === 1 &&
          snow[0] > falls[0] &&
          JSON.stringify(sounds) ===
            JSON.stringify([
              [land, snow[0]],
              [crash, snow[0]],
            ]) &&
          buzz.length === 1 &&
          buzz[0] === snow[0],
        prefix + ' impact ' + JSON.stringify(impact),
      )
      await key('p')
      await state('paused')
    }
    await key('m')
    if (kind === 'active') await context('suspended')
    await pauseFits(prefix)
    expect(await page.evaluate(() => !window.japow.sound.on), prefix + ' not muted')
    await shot('pause')
    await key('p')
    await state('riding')
    if (kind === 'active') await context('running')
    const quiet = await play('warning')
    await shot('silent-warning')
    const sliding = await play('skid')
    await shot('silent-edge')
    const off = await play('fall')
    await shot('silent-fall')
    expect(JSON.stringify(on.rows) === JSON.stringify(off.rows), prefix + ' different ride when muted')
    expect(quiet.warning === on.warning, prefix + ' different warning')
    const calls = off.pulses
    if (kind === 'active') {
      expect(quiet.pulses.at(-1) === 9 && sliding.pulses.at(-1) === 30, prefix + ' no warning or skid')
      expect(!calls.slice(sliding.pulses.length).includes(9), prefix + ' warning during skid')
      expect(JSON.stringify(calls.at(-1)) === '[40,30,70]', prefix + ' crash lost')
    } else expect(calls.length === (kind === 'absent' ? 0 : 1), prefix + ' kept asking')
    const sudden = await play('press')
    expect(JSON.stringify(sudden.rows) === JSON.stringify(noMotor.rows), prefix + ' different press when muted')
    if (kind === 'active') expect(sudden.pulses.includes(30) && !sudden.pulses.includes(9), prefix + ' press warning')
    else expect(!sudden.pulses.length, prefix + ' motor retry')
    await key('p')
    await state('paused')
    if (kind === 'active') {
      expect(await page.evaluate(() => window.pulses.at(-1) === 0), prefix + ' buzzing while paused')
      await key('v')
      await button(false)
    } else expect((await switcher.count()) === 0, prefix + ' lost device')
    await key('m')
    await key('p')
    await state('riding')
    if (kind === 'active') await context('running')
    expect(await page.evaluate(() => window.japow.sound.on), prefix + ' still muted')
    data.push({ prefix, warning: first.warning, skid: marks.skid, fall: marks.fall, calls, press: sudden.pulses })
    checked.push(prefix)
  }
  // A resort also lists the keys for the map and chair. They have to
  // fit above the buttons on a short phone with a keyboard attached.
  await page.goto('http://localhost:4173/hirafu#active')
  await page.waitForSelector('#app[data-screen=above]', { timeout: 40000 })
  await page.click('#drop')
  await state('riding')
  await key('p')
  await state('paused')
  await key('v')
  await page.waitForSelector('#vibration[aria-pressed=true]')
  for (const [width, height, bottom = 20] of [
    [320, 568],
    [568, 320],
    [390, 699],
    [844, 280],
    [390, 844],
    [844, 390],
    [1440, 900],
    [760, 280],
    [740, 280],
    [668, 375],
    [844, 340],
    [375, 661],
    [390, 700],
    [390, 744],
    [393, 852, 34],
    [430, 767, 34],
    [720, 540],
    [568, 568],
    [375, 568],
    [390, 620],
    [412, 641],
    [768, 360],
  ]) {
    const tag = 'resort-' + width + 'x' + height
    await page.setViewportSize({ width, height })
    await page.evaluate(async (bottom) => {
      await document.fonts.ready
      document.documentElement.style.setProperty('--bottom', bottom + 'px')
      document.documentElement.style.setProperty('--top', (bottom === 34 ? 49 : 14) + 'px')
    }, bottom)
    await pauseFits(tag)
    await page.screenshot({ path: 'tools/shots/feel-' + tag + '.png' })
    checked.push(tag)
  }
  await key('v')
  await page.waitForSelector('#vibration[aria-pressed=false]')
  await writeFile('tools/shots/feel.json', JSON.stringify(data, null, 2))
  return { checked, problems: errors }
}
