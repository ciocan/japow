// Playwright snippet: rides a whole lap of the real mountain at phone size, against the dev server on port 4173. It goes
// from the summit down Heavenly View and Heavenly Ridge A, takes the lift, skips to the top and gets off. It fails on
// errors, falls on the piste and a lap that does not close, and it times the frames. The map comes from
// tools/resort/bake.ts.
async (page) => {
  const out = { problems: [], laps: {} }
  page.on('pageerror', (e) => out.problems.push('pageerror ' + e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') out.problems.push('error ' + m.text())
  })
  const port = globalThis.JAPOW_PORT ?? 4173
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`http://localhost:${port}/?resort`)
  // It opens on the view from above. Enter drops in at the summit.
  const shows = (screen) =>
    page.waitForFunction((s) => document.querySelector('#app')?.dataset.screen === s, screen, { timeout: 40000 })
  await shows('above')
  await page.keyboard.press('Enter')
  await shows('riding')
  await page.evaluate(async () => {
    const { platform } = await import('/src/engine/resort.ts')
    const { GRAB } = await import('/src/engine/module.ts')
    const { game, input } = window.japow
    // Every 45 m down OpenStreetMap's lines for Heavenly View and Heavenly Ridge A, then in to the lift.
    const way = [[-544,205],[-520,245],[-489,281],[-455,311],[-418,339],[-381,366],[-344,395],[-307,422],[-273,451],[-240,483],[-206,515],[-168,542],[-128,565],[-94,596],[-67,633],[-32,663],[2,694],[39,720],[82,736],[125,747],[169,730],[211,712],[248,684],[282,654],[313,622],[344,588],[376,556],[410,524],[449,500],[489,478],[528,454],[561,423],[583,383],[594,338],[606,294],[624,252],[650,214],[683,182],[714,149],[751,121],[788,94],[830,75],[872,58],[915,42],[957,22],[993,-6]]
    const chair = game.map.lifts.find((q) => q.name === 'No.3 Quad')
    const { line: l } = chair,
      { rear, reach, gate } = platform(chair, 0),
      w = Math.atan2(l.at(-3) - l[0], l[2] - l.at(-1)),
      at = (u, v) => [
        l[0] + Math.sin(w) * v + Math.cos(w) * u,
        l[2] - Math.cos(w) * v + Math.sin(w) * u,
      ]
    // Go round the back of the hall and turn towards the reader on the right wall.
    const lift = at(reach, gate)
    way.push(at(-20, rear - 11), at(reach + 14, rear - 11), at(reach + 14, gate), lift)
    // The survey starts a little above where the board touches down.
    const bot = (window.bot = { k: 1, falls: 0, frames: [], last: 0, down: false, fast: 0, gate: null, up: false })
    input.take = () => {
      const h = game.hud,
        now = performance.now()
      if (bot.last) bot.frames.push(now - bot.last)
      bot.last = now
      if (h.tumble > 0 && !bot.down) bot.falls++
      bot.down = h.tumble > 0
      bot.fast = Math.max(bot.fast, h.speed)
      if (h.chair >= 0) bot.up = true
      if (bot.up || game.onFoot) {
        if (!bot.up && !bot.gate) bot.gate = { distance: Math.hypot(lift[0] - h.x, lift[1] - h.z), speed: h.speed }
        return { steer: 0, hold: 0, flags: 0 }
      }
      const close = bot.k >= way.length - 4
      while (bot.k < way.length - 1 && Math.hypot(way[bot.k][0] - h.x, way[bot.k][1] - h.z) < (close ? 4 : 16)) bot.k++
      const [x, z] = way[bot.k],
        off = Math.atan2(x - h.x, h.z - z) - h.dir
      const angle = Math.atan2(Math.sin(off), Math.cos(off))
      // Give the edge time to turn before checking speed on the next straight.
      const brake = Math.abs(angle) < 0.17 && h.speed > Math.min(15, Math.max(2.6, Math.hypot(lift[0] - h.x, lift[1] - h.z) * 0.15))
      return {
        steer: Math.max(-1, Math.min(1, angle * 2)),
        // Slower the closer the lift is.
        hold: brake ? 2 : 0,
        flags: brake ? GRAB : 0,
      }
    }
  })
  const shot = (name) => page.screenshot({ path: `tools/shots/resort-${name}.png` })
  for (const [k, name] of [[6, 'view'], [20, 'knoll'], [29, 'ridge'], [44, 'base']]) {
    await page.waitForFunction((k) => window.bot.k >= k, k, { timeout: 180000 })
    await shot(name)
  }
  await page.waitForFunction(() => window.japow.game.hud.chair >= 0, null, { timeout: 90000 })
  out.laps.down = await page.evaluate(() => {
    const { game } = window.japow
    return {
      falls: window.bot.falls,
      kmh: Math.round(window.bot.fast * 3.6),
      gate: window.bot.gate,
      lift: game.map.lifts[game.hud.lift]?.name,
    }
  })
  const { gate, lift } = out.laps.down
  if (!gate || gate.distance > 3.5 || gate.speed > 4) out.problems.push('missed the reader on one foot')
  if (lift !== 'No.3 Quad') out.problems.push('wrong lift ' + lift)
  await page.waitForTimeout(45000)
  await shot('chair')
  await page.click('#skip')
  await page.waitForFunction(() => window.japow.game.hud.chair < 0, null, { timeout: 40000 })
  await page.waitForTimeout(1500)
  await shot('summit')
  Object.assign(
    out,
    await page.evaluate(() => {
      const f = window.bot.frames.slice(60).sort((a, b) => a - b),
        { renderer, game } = window.japow
      return {
        top: Math.round(game.map.base + game.hud.ground),
        frames: f.length,
        ms: { middle: f[f.length >> 1].toFixed(1), slow: f[Math.floor(f.length * 0.99)].toFixed(1) },
        level: renderer.level,
        calls: renderer.calls,
        tris: Math.round(renderer.tris),
      }
    }),
  )
  if (out.laps.down.falls) out.problems.push(`${out.laps.down.falls} falls`)
  if (out.top < 980) out.problems.push(`got off at ${out.top} m`)
  return out
}
