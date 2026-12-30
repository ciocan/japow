// Track the visible length of the leading end as a board comes out of
// the powder. Compare the same line riding both ways on four setups.
async (page) => {
  const { writeFile, mkdir } = await import('node:fs/promises')
  await mkdir('tools/shots', { recursive: true })
  const checked = [],
    problems = [],
    rows = []
  page.on('pageerror', (e) => problems.push(e.message))
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1
  })
  await page.goto('http://localhost:4173/?practice')
  await page.waitForFunction(() => window.japow, null, { polling: 100, timeout: 15000 })
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height })
    const frames = await page.evaluate(async () => {
      const { aim, readDeck } = await import('/tools/browser/studio.js')
      const { game: g, renderer: r, U } = window.japow
      const { canvas } = r
      const { RUN, TRAINING, RIDING, RIGHT_FOOT, POWDER_NOSE, FORWARD_STANCE, RIDER_FLOATS, M, JUMP, SPIN_LEFT } =
        await import('/src/engine/module.ts')
      const { POWDER_BOARD } = await import('/src/engine/mode.ts')
      r.level = 0
      r.resize()
      const measure = readDeck(r, RIDER_FLOATS)
      const build = (n) => {
        const k = g.build(n)
        if (k >= 0) r.strip(k, g.stage)
        return k
      }
      const w = canvas.width,
        h = canvas.height
      const out = []
      const setups = [
        ['twin', 0],
        ['nose', POWDER_NOSE],
        ['powder', POWDER_BOARD],
        ['right', POWDER_BOARD + FORWARD_STANCE + RIGHT_FOOT],
      ]
      for (const [label, setup] of setups) {
        const mode = RUN + RIDING + TRAINING + setup
        const first = setup & RIGHT_FOOT ? -1 : 1
        r.equip(mode)
        for (const back of [false, true]) {
          const { Recorder } = await import('/src/engine/recording.ts')
          const tape = new Recorder(g)
          g.start(7717, mode)
          tape.reset()
          for (let j = 0; build(64) !== -2; j++) if (j > 5000) throw Error('short mountain')
          const samples =
            innerWidth === 390 && (label === 'twin' || label === 'powder')
              ? Array.from({ length: 70 }, (_, i) => 501 + i)
              : [501, 520, 535, 536, 537, 552, 570]
          for (let i = 0; i <= samples.at(-1); i++) {
            build(6)
            const steer = i < 154 || i > 476 ? 0 : Math.floor((i - 154) / 63) % 2 === 0 ? 0.92 : -0.92
            g.frame(1 / 60, steer, 0, back && i === 72 ? JUMP | SPIN_LEFT : 0, r.aspect, 330, 1, tape.at)
            if (!samples.includes(i)) continue
            const m = g.motion(),
              head = g.hud
            const name = label + '-' + (back ? 'reverse' : 'glide') + '-' + i
            if (head.air || head.tumble || Math.cos(head.spin) < 0 !== back || tape.moves)
              throw Error('wrong pose ' + name)
            const b = U.rider + 16 * 12,
              u = g.uni,
              stock = u.slice()
            const point = (x, y, z) =>
              [0, 4, 8].map(
                (row) =>
                  u[b + row] * x * first * (back ? -1 : 1) + u[b + row + 1] * y + u[b + row + 2] * z + u[b + row + 3],
              )
            const draw = () => {
              new Uint8Array(g.e.memory.buffer, r.drift, g.e.jp_drift_size()).fill(0)
              r.freshTrail = r.freshEye = true
              r.draw(g, 0)
            }
            aim(g, U, point(0, 1.9, 0), point(0, 0, 0), 0.48 / Math.min(1, r.aspect), r.aspect)
            const where = (x) => {
              const [a, b, c] = point(x, 0, 0)
              const row = (j) => u[U.view + j] * a + u[U.view + j + 4] * b + u[U.view + j + 8] * c + u[U.view + j + 12]
              return [(1 + row(0) / row(3)) * w * 0.5, (1 + row(1) / row(3)) * h * 0.5]
            }
            const [mx, my] = where(0),
              [x1, y1] = where(1)
            const ex = x1 - mx,
              ey = y1 - my,
              len = ex * ex + ey * ey
            // Project the long axis in a view normal to the top sheet.
            // Count the exposed part of each 4 cm slice, tail to nose.
            const all = Array(40).fill(0),
              seen = Array(40).fill(0)
            measure(draw, (index, visible) => {
              const x = (index % w) + 0.5 - mx,
                y = Math.floor(index / w) + 0.5 - my
              const k = Math.floor((x * ex + y * ey) / len / 0.04) + 20
              if (k < 0 || k >= 40) return
              all[k]++
              if (visible) seen[k]++
            })
            u.set(stock)
            let png = null
            if ([501, 536, 570].includes(i)) {
              if (r.aspect > 1.3) aim(g, U, point(0.81, 0.47, 1.3), point(0.44, 0.07, 0), 0.5, r.aspect)
              draw()
              png = canvas.toDataURL()
            }
            out.push({
              i,
              name,
              all,
              seen,
              depth: m[M.terrain] - m[M.y],
              weight: m[M.normal],
              speed: m[M.speed],
              roll: m[M.tilt],
              groom: head.groom,
              png,
            })
            u.set(stock)
          }
        }
      }
      return out
    })
    let previous
    for (const { png, name, ...sample } of frames) {
      const key = 'powder-' + name + '-' + width + 'x' + height
      // The leading end should join the boot without forcing the
      // whole board above the snow. Look for an empty slice or a pop.
      const portion = sample.seen.map((v, k) => v / Math.max(1, sample.all[k]))
      const front = portion.slice(27, 37)
      const visible = front.reduce((s, n) => s + n, 0) / front.length
      if (sample.depth < 0.03 || sample.depth > 0.16 || sample.weight < 5 || sample.speed < 15)
        problems.push(key + ' wrong line')
      if (Math.min(...sample.all.slice(27, 37)) < 20 || Math.min(...front) < 0.3 || visible < 0.5)
        problems.push(key + ' broken nose')
      if (sample.depth > 0.125 && portion.slice(3, 13).every((v) => v > 0.97)) problems.push(key + ' no immersion')
      if (previous && previous.i + 1 === sample.i && Math.abs(visible - previous.visible) > 0.15)
        problems.push(key + ' nose jump')
      previous = { i: sample.i, visible }
      rows.push({ key, visible, ...sample })
      if (png) await writeFile('tools/shots/' + key + '.png', Buffer.from(png.split(',')[1], 'base64'))
      checked.push(key)
    }
  }
  await writeFile('powder.json', JSON.stringify(rows))
  return { checked, problems }
}
