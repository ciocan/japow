// Playwright snippet: plays in real time through real pointer events, the way a thumb would.
// It checks that touch steers, jumps and flips, that menus work, and it times frames.
async (page) => {
  const out = { problems: [] }
  page.on('pageerror', (e) => out.problems.push('pageerror ' + e.message))
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) out.problems.push(m.type() + ' ' + m.text()) })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('http://localhost:4173/')
  await page.waitForFunction(() => window.japow)
  await page.waitForTimeout(1500)
  await page.screenshot({ path: 'tools/shots/title.png' })
  out.gpu = await page.evaluate(() => { const gl = window.japow.renderer.gl, e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown' })
  await page.click('#go')
  await page.waitForTimeout(700)
  const expect = async (name, fn) => { if (!(await page.evaluate(fn))) out.problems.push('FAILED ' + name) }
  await expect('riding after Drop in', () => window.japow.game.hud.mode === 1 && document.body.dataset.screen === 'riding')
  // Slide right, then left: lean must follow.
  await page.mouse.move(195, 640); await page.mouse.down()
  await page.mouse.move(280, 640, { steps: 6 }); await page.waitForTimeout(350)
  out.right = await page.evaluate(() => window.japow.game.hud.lean)
  await page.screenshot({ path: 'tools/shots/carve-right.png' })
  await page.mouse.move(150, 640, { steps: 8 }); await page.waitForTimeout(450)
  out.left = await page.evaluate(() => window.japow.game.hud.lean)
  await page.screenshot({ path: 'tools/shots/carve-left.png' })
  if (!(out.right > 0.4)) out.problems.push('FAILED slide right leans right')
  if (!(out.left < -0.4)) out.problems.push('FAILED slide left leans left')
  // Flick up: leaves the snow.
  await page.mouse.move(200, 640, { steps: 4 })
  await page.evaluate(() => { window.__air = 0; const t = setInterval(() => { window.__air = Math.max(window.__air, window.japow.game.hud.air) }, 10); setTimeout(() => clearInterval(t), 1500) })
  await page.mouse.move(202, 560, { steps: 3 }); await page.waitForTimeout(260)
  await page.screenshot({ path: 'tools/shots/jump.png' })
  await page.waitForTimeout(1000)
  await page.mouse.up()
  out.air = await page.evaluate(() => window.__air)
  if (!(out.air > 0.25)) out.problems.push('FAILED flick up jumps')
  // Pull down on the snow: the nose lifts. Slide: the board comes round. Let go: it scores.
  await page.evaluate(() => {
    const w = window.__seen = { press: 0, twirl: 0, events: [] }, { hud } = window.japow, event = hud.event
    hud.event = function (e) { w.events.push(e[0]); return event.call(this, e) }
    window.__poll = setInterval(() => { const h = window.japow.game.hud; w.press = Math.max(w.press, h.press); w.twirl = Math.max(w.twirl, Math.abs(h.twirl)) }, 8)
  })
  for (let tries = 0; tries < 4; tries++) {
    await page.waitForFunction(() => window.japow.game.hud.air === 0 && window.japow.game.hud.tumble <= 0)
    await page.mouse.move(195, 560); await page.mouse.down()
    await page.mouse.move(195, 640, { steps: 4 }); await page.waitForTimeout(450)
    await page.mouse.move(290, 645, { steps: 5 }); await page.waitForTimeout(650)
    if (!tries) await page.screenshot({ path: 'tools/shots/butter-live.png' })
    await page.mouse.up(); await page.waitForTimeout(500)
    if (await page.evaluate(() => window.__seen.events.includes(17))) break
  }
  out.press = await page.evaluate(() => { clearInterval(window.__poll); return window.__seen })
  if (!(out.press.press > 0.8)) out.problems.push('FAILED pulling down presses the tail')
  if (!(out.press.twirl > 1.5)) out.problems.push('FAILED sliding in a press turns the board')
  if (!out.press.events.includes(17)) out.problems.push('FAILED letting go scores a butter')
  delete out.press.events
  // Pause and resume.
  await page.click('#pause'); await page.waitForTimeout(150)
  await expect('pause screen', () => document.body.dataset.screen === 'paused' && !document.getElementById('paused').hidden)
  const t0 = await page.evaluate(() => window.japow.game.hud.clock); await page.waitForTimeout(300)
  if (t0 !== await page.evaluate(() => window.japow.game.hud.clock)) out.problems.push('FAILED time stops while paused')
  await page.click('#resume'); await page.waitForTimeout(200)
  await expect('resumes', () => document.body.dataset.screen === 'riding' && window.japow.game.hud.clock > 0)
  await page.click('#sound')
  await expect('sound off', () => document.getElementById('sound').getAttribute('aria-pressed') === 'false' && window.japow.sound.ctx?.state === 'running')
  await page.click('#sound')
  // Ride on the autopilot in real time and time the frames.
  const time = (s) => page.evaluate((s) => new Promise((done) => {
    const { input, game } = window.japow, take = input.take, gaps = [], work = [], draw = window.japow.renderer.draw
    input.take = () => ({ steer: game.guide(), hold: 1, flags: 0 })
    let last = 0, n = 0
    const f = (t) => { if (last) gaps.push(t - last); last = t; if (++n < s * 60) requestAnimationFrame(f); else { input.take = take; gaps.sort((a, b) => a - b); const q = (p) => +gaps[Math.floor(gaps.length * p)].toFixed(1); done({ mean: +(gaps.reduce((a, b) => a + b) / gaps.length).toFixed(2), p50: q(0.5), p95: q(0.95), p99: q(0.99), max: q(0.9999), level: window.japow.renderer.level, size: window.japow.renderer.canvas.width + 'x' + window.japow.renderer.canvas.height, metres: Math.round(game.hud.metres), mode: game.hud.mode }) } }
    requestAnimationFrame(f)
  }), s)
  out.frames = await time(15)
  await page.screenshot({ path: 'tools/shots/live.png' })
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 })
  out.throttled = await time(12)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
  await page.screenshot({ path: 'tools/shots/live2.png' })
  // Hit things until the run ends, then ride again.
  await page.evaluate(() => { const { input } = window.japow; window.__take = input.take; input.take = () => ({ steer: 1, hold: 1, flags: Math.random() < 0.05 ? 7 : 0 }) })
  out.ended = await page.waitForFunction(() => document.body.dataset.screen === 'over', null, { timeout: 60000 }).then(() => true, () => false)
  await page.waitForTimeout(700)
  await page.screenshot({ path: 'tools/shots/over.png' })
  if (!out.ended) out.problems.push('FAILED a careless run ends')
  else {
    await page.evaluate(() => { window.japow.input.take = window.__take })
    await page.click('#again'); await page.waitForTimeout(900)
    await expect('Ride again starts a new run', () => window.japow.game.hud.mode === 1 && window.japow.game.hud.metres < 60 && document.body.dataset.screen === 'riding')
  }
  return out
}
