// Listen through the real Web Audio graph without sending sound to the speakers.
// Run the same turn in both directions. Isolate snow before adding the other voices.
async (page) => {
  const { mkdir, writeFile } = await import('node:fs/promises')
  const problems = [],
    checked = []
  page.on('pageerror', (e) => problems.push(e.message))
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1
  })
  await page.goto('http://localhost:4173/?practice')
  await page.waitForFunction(() => window.japow, null, { polling: 100, timeout: 15000 })
  const rows = await page.evaluate(async () => {
    const { game: g, sound } = window.japow
    const { E, GRAB, LAYERS, RUN, TRAINING, PRACTICE } = await import('/src/engine/module.ts')
    const Audio = window.AudioContext
    const random = Math.random
    const out = []
    // Start each isolated turn at the same place in the wind sample.
    async function listen(rate, side, all, start = 41) {
      const seconds = 11
      const ctx = new OfflineAudioContext(2, rate * seconds, rate)
      let seed = start
      Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
      let clock = 0,
        pan = 0,
        peak = 0,
        last = 0,
        count = 0
      // Schedule each picture at its recorded time. The native context renders
      // the completed graph in one pass, independent of the display clock.
      window.AudioContext = class {
        constructor() {
          return new Proxy(ctx, {
            get(_, key) {
              if (key === 'currentTime') return clock
              if (key === 'state') return 'running'
              if (key === 'resume' || key === 'close') return async () => {}
              const field = ctx[key]
              return typeof field === 'function' ? field.bind(ctx) : field
            },
          })
        }
      }
      const source = Object.create(g)
      if (!all) source.e = { ...g.e, jp_next_beat: () => Infinity }
      source.mix = (music, time, pointer) => {
        const n = g.mix(music, time, pointer)
        const p = new Float64Array(g.e.memory.buffer, pointer, LAYERS)
        if (!p.every(Number.isFinite)) throw Error('non-finite sound')
        if (p[11] > peak) {
          peak = p[11]
          pan = p[13]
        }
        if (p[2] || p[4] || p[8] || p[11]) last = clock
        if (!all) p[0] = 0
        return all ? n : 0
      }
      g.start(4242, RUN + TRAINING + PRACTICE)
      for (let i = 0; g.build(64) !== -2; i++) if (i > 5000) throw Error('no start')
      const player = new sound.constructor(source)
      player.start()
      for (let i = 0; i < 60 * seconds; i++) {
        clock = i / 60
        const brake = i >= 154
        g.prepare()
        g.frame(1 / 60, brake && i < 163 ? side : 0, brake ? 2 : 0, brake ? GRAB : 0, 1.8, 320, 1)
        player.frame()
        if (all) for (const [e, a, b] of g.events) player.event(e, a, b)
        if (i === 394) player.event(E.pop, 0, 0)
        if (i === 428) {
          for (let k = 0; k < 8; k++) player.event(E.land, 1, 1)
          if (all) {
            for (const e of [E.skid, E.save, E.slide, E.crash, E.great, E.trick]) player.event(e, 3, 1)
          }
        }
        if (i === 492) player.toggle(false)
        if (i === 520) player.event(E.crash, 3, 1)
        if (i === 558) player.toggle(true)
        if (i === 575) player.event(E.land, 0.65, 0.5)
        if (i === 579) player.event(E.land, 0.25, 0.3)
        count++
      }
      const pcm = await ctx.startRendering()
      player.close()
      const L = pcm.getChannelData(0),
        R = pcm.getChannelData(1)
      function read(a, b) {
        const n = Math.floor(b * rate) - Math.floor(a * rate)
        let left = 0,
          right = 0,
          top = 0,
          step = 0
        for (let i = Math.floor(a * rate); i < Math.floor(b * rate); i++) {
          left += L[i] * L[i]
          right += R[i] * R[i]
          top = Math.max(top, Math.abs(L[i]), Math.abs(R[i]))
          if (i) step = Math.max(step, Math.abs(L[i] - L[i - 1]), Math.abs(R[i] - R[i - 1]))
        }
        return { rms: Math.sqrt((left + right) / (2 * n)), top, step, balance: (right - left) / (left + right + 1e-15) }
      }
      return {
        start,
        rate,
        side,
        all,
        count,
        peak,
        pan,
        last,
        full: read(0, seconds),
        flat: read(1.7, 2.4),
        stop: read(2.84, 3.54),
        rest: read(6.1, 6.51),
        pop: read(6.57, 6.8),
        landing: read(7.14, 7.46),
        mute: read(8.92, 9.28),
        again: read(9.6, 9.92),
      }
    }
    try {
      for (const rate of [44100, 48000, 96000]) {
        for (const direction of [-1, 1]) out.push(await listen(rate, direction, false))
        for (const seed of [41, 23717, 5704, 16381]) out.push(await listen(rate, 1, true, seed))
      }
    } finally {
      window.AudioContext = Audio
      Math.random = random
    }
    return out
  })
  await mkdir('tools/shots', { recursive: true })
  await writeFile('tools/shots/audio.json', JSON.stringify(rows, null, 2))
  for (const row of rows) {
    const { rate, side, all, peak, pan, full, flat, stop, rest, pop, landing, mute, again } = row
    const tag = [rate, side, all ? 'mix' : 'snow', row.start].join(' ')
    const check = (ok, message) => {
      if (!ok) problems.push(tag + ' ' + message)
    }
    check(row.count === 660 && peak > 0.38 && Math.abs(pan) < 0.36, 'contact')
    check(full.top < 1 && full.step < 0.62, 'clipping or click')
    check(flat.rms > 0.001 && stop.rms > 0.01, 'board')
    check(pop.rms > 0.005 && landing.rms > 0.02, 'takeoff and impact')
    check(mute.top < 0.00001 && again.rms > 0.01, 'mute and resume')
    if (!all) {
      check(stop.rms > flat.rms * 1.35 && rest.rms < 0.00001, 'scrape at rest')
      check(Math.abs(stop.balance) > 0.02, 'one side')
    } else check(rest.rms > 0.001, 'wind')
    checked.push(tag)
  }
  for (const rate of [44100, 48000, 96000]) {
    const [a, b] = rows.filter((r) => !r.all && r.rate === rate)
    if (a.stop.balance * b.stop.balance >= 0) problems.push('same ear at ' + rate)
  }
  // A phone can deny audio focus, interrupt the graph or run out of
  // contexts. A later tap must still be able to wake the same game.
  const wake = await page.evaluate(async () => {
    const { game, sound } = window.japow
    const Audio = window.AudioContext
    const original = Object.getOwnPropertyDescriptor(navigator, 'audioSession')
    const player = new sound.constructor(game)
    const wait = () => new Promise((resolve) => setTimeout(resolve, 30))
    try {
      player.wake()
      if (player.ctx) throw Error('sound before the first ride')
      window.AudioContext = class {
        constructor() {
          throw Error('audio device busy')
        }
      }
      player.start()
      if (player.ctx) throw Error('unexpected context')
      Object.defineProperty(navigator, 'audioSession', {
        configurable: true,
        value: {
          set type(value) {
            throw Error('audio focus unavailable')
          },
        },
      })
      window.AudioContext = Audio
      player.wake()
      const ctx = player.ctx
      if (!ctx) throw Error('tap after busy device did not retry')
      // Wait for each hardware state change. An audio callback can arrive
      // between two animation frames or well after both of them.
      const state = async (wanted) => {
        for (let i = 0; i < 100; i++) {
          if (ctx.state === wanted) return
          await wait()
        }
        throw Error('audio stayed ' + ctx.state + ' waiting for ' + wanted)
      }
      const first = ctx.resume.bind(ctx)
      await first()
      player.toggle(false)
      player.toggle(true)
      await ctx.suspend()
      ctx.resume = async () => {
        throw Error('interrupted')
      }
      player.wake()
      await wait()
      ctx.resume = first
      player.wake()
      await state('running')
      player.pause()
      await state('suspended')
      player.wake()
      await wait()
      if (ctx.state !== 'suspended') throw Error('tap on pause woke the graph')
      player.resume()
      await state('running')
      return true
    } finally {
      player.close()
      window.AudioContext = Audio
      if (original) Object.defineProperty(navigator, 'audioSession', original)
      else delete navigator.audioSession
    }
  })
  if (!wake) problems.push('failed to wake')
  checked.push('late audio permission')
  return { checked, problems }
}
