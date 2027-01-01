// Playwright snippet: rides one seeded mountain and photographs every zone and every new move, each
// at the moment it happens. Time is stepped by hand, so each run gives the same pictures.
async (page) => {
  const URL_ = 'http://localhost:4173/?old',
    OUT = 'tools/shots/',
    notes = []
  page.on('pageerror', (e) => notes.push('pageerror ' + e.message))
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type())) notes.push(m.type() + ' ' + m.text())
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => {
    window.requestAnimationFrame = (f) => {
      window.__next = f
      return 1
    }
  })
  await page.goto(URL_)
  // The studio holds animation callbacks until the ride is ready.
  await page.waitForFunction(() => window.japow, null, { polling: 100 })
  await page.evaluate(() => {
    const { game, renderer, hud, begin } = window.japow
    // Each picture waits for its moment. `into` is metres since the zone began.
    window.SHOTS = {
      'first-gate': (h) => h.zone === 0 && h.gates === 0 && h.world > 80,
      gate: (h) =>
        h.zone === 1 &&
        [2, 32].some((at) => {
          const d = (at - (h.world % 60) + 60) % 60
          return d < 13 && d > 9
        }),
      bowl: (h, into) => h.zone === 0 && into > 200,
      glade: (h, into) => h.zone === 1 && into > 150,
      pillows: (h, into) => h.zone === 2 && into > 170,
      gully: (h, into) => h.zone === 3 && into > 150,
      lanterns: (h, into) => h.zone === 4 && into > 170,
      'park-tip': (h, into) => h.zone === 5 && into > 30,
      'park-jump': (h, into) => h.zone === 5 && into > 60 && h.air > 0.35,
      'park-rail-ahead': (h, into, m) =>
        h.zone === 5 &&
        into > 60 &&
        h.metres + 42 > 0 &&
        Math.floor((h.metres + 42) / 60) % 2 === 1 &&
        (h.metres + 42) % 60 < 8 &&
        h.air === 0,
      rail: (h) => h.grind > 0.22,
      boardslide: (h) => h.grind > 0.3 && Math.abs(h.spin) > 1.2,
      piste: (h, into) => h.zone === 6 && into > 70,
      'laid-right': (h) => h.zone === 6 && h.laid > 0.93 && h.lean > 1.2,
      'laid-left': (h) => h.zone === 6 && h.laid > 0.93 && h.lean < -1.2,
      press: (h) => h.press > 0.9 && Math.abs(h.twirl) < 0.7,
      butter: (h) => h.press > 0.95 && Math.abs(h.twirl) > 1.4,
      monsters: (h, into) => h.zone === 7 && into > 150,
      pipe: (h, into) => h.zone === 8 && into > 110,
      'pipe-wall': (h) => h.zone === 8 && Math.abs(h.u) > 8 && h.groom > 0.8,
      'night-park': (h, into) => h.zone === 5 && h.metres > 4500 && into > 170,
    }
    window.left = new Set(Object.keys(window.SHOTS))
    const m = (window.memo = { zone: -1, from: 0, t: 0 })
    const steer = (h, into) => {
      if (h.grind > 0 && !window.left.has('rail')) return 1
      if (h.zone === 6 && into > 110 && into < 520) return Math.sin(m.t * 2.0) > 0 ? 1 : -1
      if (h.zone === 6 && into > 600 && into < 680) return 0.7
      if (h.zone === 8 && into > 130 && Math.abs(h.u) < 12) return Math.sin(m.t * 1.6) > 0 ? 1 : -1
      return game.guide()
    }
    /** Ride until the next picture is due and return its name. */
    window.ride = () => {
      for (let i = 0; i < 60 * 600; i++) {
        for (let j = 0; j < 2; j++) {
          const k = game.build(3)
          if (k >= 0) renderer.strip(k, game.stage)
        }
        let h = game.hud,
          into = h.metres - m.from
        m.t += 1 / 60
        game.frame(1 / 60, steer(h, into), h.zone === 6 && into > 600 && into < 680 ? 2 : 1, 0, renderer.aspect, 330, 1)
        for (const e of game.events) hud.event(e)
        h = game.hud
        if (h.zone !== m.zone) {
          m.zone = h.zone
          m.from = h.metres
        }
        into = h.metres - m.from
        hud.frame(h, 1 / 60)
        for (const name of window.left) {
          if (!window.SHOTS[name](h, into, m)) continue
          window.left.delete(name)
          renderer.freshTrail = true
          renderer.draw(game, 1 / 60)
          renderer.gl.finish()
          return { name, ...h, calls: renderer.calls, tris: Math.round(renderer.tris) }
        }
        if (h.metres > 9000) return null
      }
      return null
    }
    begin(3, 4242)
    window.japow.show('riding')
    document.getElementById('white').style.display = 'none'
  })
  for (;;) {
    const h = await page.evaluate(() => window.ride())
    if (!h) break
    await page.screenshot({ path: `${OUT}${h.name}.png`, scale: 'css' })
    notes.push(
      `${h.name}: ${Math.round(h.metres)} m, ${Math.round(h.speed * 3.6)} km/h, lean ${h.lean.toFixed(2)}, birds ${h.flock}, ${h.calls} calls, ${h.tris} triangles`,
    )
    if (await page.evaluate(() => window.left.size === 0)) break
  }
  const missed = await page.evaluate(() => [...window.left])
  if (missed.length) notes.push('MISSED ' + missed.join(', '))
  return notes
}
