// The page sees the tap and the trick. Only a fresh request on a
// released edge gets a takeoff, on either side of the board.
async (page) => {
  const { mkdir } = await import('node:fs/promises')
  await mkdir('tools/shots', { recursive: true })
  const problems = [],
    checked = []
  page.on('pageerror', (err) => problems.push(err.message))
  const cdp = await page.context().newCDPSession(page)
  const fingers = new Map()
  const touch = async (id, x, y) => {
    const type = fingers.has(id) ? 'touchMove' : 'touchStart'
    fingers.set(id, { id, x, y })
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...fingers.values()] })
  }
  const up = async (id) => {
    const point = fingers.get(id)
    fingers.delete(id)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [point] })
  }
  const play = (frames, reset = false) =>
    page.evaluate(([frames, reset]) => window.advance(frames, reset), [frames, reset])
  const shot = async (key) => {
    await page.screenshot({ path: 'tools/shots/moves-' + key + '.png' })
    checked.push(key)
  }
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height })
    await page.goto('http://localhost:4173/?practice')
    await page.waitForSelector('#app[data-screen=title] #go')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => window.japow.game.hud.mode === 1 && window.japow.game.hud.clock > 0.4)
    await page.evaluate(async () => {
      const frame = window.requestAnimationFrame.bind(window)
      window.requestAnimationFrame = () => 0
      await new Promise((resolve) => frame(() => frame(resolve)))
      const { begin, game: g, step, renderer, input } = window.japow
      const { E, M, RIDING } = await import('/src/engine/module.ts')
      const take = input.take.bind(input)
      let flags = 0
      input.take = (dt) => {
        const c = take(dt)
        flags |= c.flags
        return c
      }
      window.advance = (n, reset) => {
        if (reset) {
          input.clear()
          begin(RIDING, 4242)
        }
        let popped = 0,
          air = 0
        flags = 0
        for (let i = 0; i < n; i++) {
          step(1 / 60)
          if (g.events.some(([e]) => e === E.pop)) popped++
          air = Math.max(air, g.hud.air)
        }
        renderer.draw(g, 1 / 60)
        const m = g.motion()
        return { flags, popped, air, angle: m[M.roll], lean: g.hud.lean, load: m[M.normal] }
      }
    })
    for (const side of [-1, 1]) {
      const key = side < 0 ? 'ArrowLeft' : 'ArrowRight'
      const l = width * 0.25,
        r = width * 0.75,
        y = height * 0.64
      for (const mode of ['space', 'spin', 'tap', 'flick']) {
        const label = [mode, side < 0 ? 'left' : 'right', width + 'x' + height].join('-')
        const screen = mode === 'tap' || mode === 'flick'
        await play(50, true)
        if (screen) {
          await touch(1, l, y)
          await touch(1, l + side * 68, y)
        } else await page.keyboard.down(key)
        const turn = await play(24)
        if (turn.lean * side < 0.6 || turn.angle * side < 0.6 || turn.load < 0.5)
          problems.push([label, 'no edge', turn])
        if (screen) {
          await touch(2, r, y)
          if (mode === 'flick') await touch(2, r - 55, y)
          await up(2)
        } else await page.keyboard.press(mode === 'space' ? 'Space' : 'j')
        const pressed = await play(10)
        const want = mode === 'tap' || mode === 'space' ? 1 : 9
        if (pressed.flags !== want) problems.push([label, 'missing command', pressed])
        await shot(label + '-carve')
        if (screen) await up(1)
        else await page.keyboard.up(key)
        const after = await play(35)
        if (pressed.popped + after.popped || pressed.air || after.air)
          problems.push([label, 'took off', pressed, after])
        if (screen) {
          await touch(2, r, y)
          await up(2)
        } else await page.keyboard.press('Space')
        const straight = await play(14)
        if (straight.popped !== 1 || straight.air < 0.1) problems.push([label, 'could not jump', straight])
        await shot(label + '-jump')
      }
    }
  }
  return { checked, problems }
}
