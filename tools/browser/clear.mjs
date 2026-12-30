// Compare the text boxes at a trick to the pixels actually occupied by
// the rider. Keep the snow, shadows and camera unchanged for the second draw.
async (page) => {
  const { readFile, mkdir, writeFile } = await import('node:fs/promises')
  const { hz, captures } = JSON.parse(await readFile('../joints/poses.json', 'utf8'))
  if (hz !== 120 || captures.length !== 44) throw Error('Run joints.ts first')
  const problems = [],
    checked = [],
    report = []
  page.on('pageerror', (e) => problems.push(e.message))
  await mkdir('tools/shots', { recursive: true })
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1
  })
  await page.exposeFunction('saveClearShot', (key) =>
    page.screenshot({ path: 'tools/shots/' + key + '.png' }).then(() => {}),
  )
  const cdp = await page.context().newCDPSession(page)
  const sizes = [
    [390, 844],
    [844, 390],
    [390, 699],
    [844, 280],
    [1440, 900],
    [320, 568],
    [568, 320],
    [393, 852, 16, 59, 34],
    [852, 393, 59, 14, 21],
    [1280, 720],
  ]
  for (const practice of [true, false]) {
    await page.goto('http://localhost:4173/' + (practice ? '?practice' : ''))
    await page.waitForFunction(() => window.japow, null, { polling: 100, timeout: 15000 })
    await page.evaluate(async () => {
      await document.fonts.ready
      window.japow.show('riding')
    })
    await page.waitForFunction(
      () =>
        document.querySelector('#app').dataset.screen === 'riding' &&
        Number(getComputedStyle(document.querySelector('#run-hud')).opacity) === 1,
      null,
      { polling: 100, timeout: 5000 },
    )
    const moments = practice
      ? {
          ollie: ['top', 'land'],
          link: ['nose', 'top', 'butter', 'left', 'right'],
          'rail-across': ['entry', 'balance', 'exit', 'land'],
          'rail-pop': ['exit', 'land'],
          japan: ['grip', 'land'],
          high: ['crest', 'gap'],
          rush: ['skid'],
        }
      : { ollie: ['begin', 'tail', 'top'] }
    const rides = captures.filter(({ name }) => name in moments)
    for (const [width, height, side = 16, top = 14, bottom = 20] of sizes) {
      const touch = width !== 1280
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: touch })
      await page.setViewportSize({ width, height })
      await page.evaluate(
        ({ top, side, bottom, touch }) => {
          if (matchMedia('(pointer:coarse)').matches !== touch) throw Error('Missing input method')
          const root = document.documentElement.style
          for (const [key, val] of Object.entries({ top, side, bottom })) root.setProperty('--' + key, val + 'px')
          window.japow.renderer.level = 0
          window.japow.renderer.resize()
        },
        { top, side, bottom, touch },
      )
      for (const scene of rides) {
        const result = await page.evaluate(
          async ({ scene, hz, moments, practice }) => {
            const { game: g, renderer: r } = window.japow
            localStorage.removeItem('japow-coach')
            const { RANKED } = await import('/src/engine/mode.ts')
            const { RunHud } = await import('/src/engine/run-hud.ts')
            const hud = practice ? window.japow.hud : new RunHud(g, document.querySelector('#app'), true)
            const { gl, canvas } = r
            const w = canvas.width,
              h = canvas.height,
              shots = []
            function pixels() {
              r.draw(g, 0)
              const data = new Uint8Array(w * h * 4)
              gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data)
              return data
            }
            const frame = (label) => {
              r.freshTrail = r.freshEye = true
              const shown = pixels(),
                draw = r.drawRider
              let bare
              try {
                r.drawRider = (pass, game) => {
                  if (pass !== 'rider') draw.call(r, pass, game)
                }
                bare = pixels()
              } finally {
                r.drawRider = draw
              }
              r.draw(g, 0)
              const body = []
              for (let j = 0; j < shown.length; j += 4) {
                if (
                  Math.abs(shown[j] - bare[j]) +
                    Math.abs(shown[j + 1] - bare[j + 1]) +
                    Math.abs(shown[j + 2] - bare[j + 2]) <=
                  12
                )
                  continue
                const k = j / 4
                body.push([(((k % w) + 0.5) * innerWidth) / w, ((h - 0.5 - Math.floor(k / w)) * innerHeight) / h])
              }
              if (body.length < 100) throw Error('no rider')
              const boxes = []
              const add = (id, b) => {
                const { left, right, top, bottom } = b
                if (b.width <= 0 || b.height <= 0) return
                const hit = body.filter(
                  ([x, y]) => x > left - 3 && x < right + 3 && y > top - 3 && y < bottom + 3,
                ).length
                boxes.push({ id, left, right, top, bottom, hit })
              }
              for (const node of document.querySelectorAll(
                '#run-score,#run-times,#run-flock i,#run-calls > div,#run-tip,#run-speed,#run-speed + small,#practice,#pads > div > span',
              )) {
                if (+getComputedStyle(node).opacity < 0.1) continue
                const id = node.closest('#pads')
                  ? 'hints'
                  : node.closest('#run-flock')
                    ? 'birds'
                    : node.tagName === 'SMALL'
                      ? 'run-speed'
                      : node.id || node.parentElement.id
                if (node.tagName === 'I') {
                  add(id, node.getBoundingClientRect())
                  continue
                }
                const range = document.createRange()
                range.selectNodeContents(node)
                for (const b of range.getClientRects()) add(id, b)
              }
              for (const button of document.querySelectorAll('#pause,#full,#sound'))
                add('buttons', button.getBoundingClientRect())
              const way = document.querySelector('#run-way').closest('.group\\/way')
              add('way', way.getBoundingClientRect())
              if (!boxes.some((b) => b.id === 'run-score') || !boxes.some((b) => b.id === 'run-speed'))
                throw Error('missing text')
              if (!practice && !boxes.some((b) => b.id === 'run-tip')) throw Error('missing lesson')
              let contrast
              if (label === 'loss') {
                const loss = document.querySelector('#run-times b')
                if (loss?.textContent !== '-6') throw Error('Missing lost birds')
                const style = getComputedStyle(loss)
                const light = (rgb) =>
                  rgb
                    .match(/[\d.]+/g)
                    .slice(0, 3)
                    .reduce((sum, n, i) => {
                      const x = Number(n) / 255
                      return (
                        sum + [0.2126, 0.7152, 0.0722][i] * (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)
                      )
                    }, 0.05)
                contrast = light(style.color) / light(style.webkitTextStrokeColor)
                if (!Number.isFinite(contrast) || parseFloat(style.webkitTextStrokeWidth) < 3) throw Error('No outline')
              }
              return {
                label,
                contrast,
                boxes,
                body: body.length,
                score: document.querySelector('#run-score').textContent,
                call: document.querySelector('#run-calls').textContent,
              }
            }
            const { name, mode, moves, seed, marks } = scene
            const at = Object.fromEntries(moments[name].map((label) => [marks[label], label]))
            hud.reset(0, 0)
            g.start(seed, practice ? mode : RANKED)
            for (let i = 0; i < 5000; i++) {
              const k = g.build(64)
              if (k === -2) break
              if (k >= 0) r.strip(k, g.stage)
            }
            let stale = false
            for (const [i, [push, hold, mask, dt = 1 / hz]] of moves.entries()) {
              const strip = g.prepare()
              if (strip >= 0) r.strip(strip, g.stage)
              g.frame(dt, push, hold, mask, r.aspect, r.quality.far, r.quality.detail)
              for (const event of g.events) hud.event(event)
              hud.frame(g.hud, dt)
              if (!i && document.querySelector('#run-times b')) stale = true
              if (!(i in at)) continue
              // Hold the words at full opacity, even when the ride was longer than the animation.
              const take = async (label, time) => {
                for (const a of document.querySelector('#run-hud').getAnimations({ subtree: true })) {
                  a.pause()
                  a.currentTime = time
                }
                const entry = frame(label)
                if (gl.isContextLost() || gl.getError()) throw Error('Missing picture')
                const key = ['clear', practice ? name : 'lesson', entry.label, innerWidth + 'x' + innerHeight].join('-')
                await window.saveClearShot(key)
                shots.push({ ...entry, key, stale, hint: document.querySelector('#run-tip').textContent })
              }
              await take(at[i], at[i] === 'land' ? 180 : 500)
              if (!practice && at[i] === 'top') {
                // Stress the layout with a full flock and a long name at the peak of its bounce.
                const { E } = await import('/src/engine/module.ts')
                hud.event([E.trick, 6, 23, 12345])
                hud.frame({ ...g.hud, score: 1234567, flock: 12, speed: 36, wear: 0.8, saves: 0 }, 2)
                await take('warning', 180)
                hud.frame({ ...g.hud, score: 1234567, flock: 6, speed: 30 }, 1 / hz)
                await take('loss', 500)
                const [a] = document.querySelector('#run-tip').getAnimations()
                a.finish()
              }
            }
            return shots
          },
          { scene, hz, moments, practice },
        )
        if (!practice) {
          await page.waitForFunction(() => !document.querySelector('#run-tip').hasAttribute('data-on'), null, {
            polling: 100,
            timeout: 2500,
          })
          if (touch && !(await page.locator('#pads>div>span').first().isVisible()))
            problems.push(width + ' no captions after lesson')
        }
        for (const { key: name, ...m } of result) {
          checked.push(name)
          report.push({ name, ...m })
          if (
            !practice &&
            !(['warning', 'loss'].includes(m.label) ? /chattering/ : touch ? /thumb/ : /arrows/).test(m.hint)
          )
            problems.push(name + ' wrong lesson')
          if (m.label === 'warning' && (!m.call.includes('stalefish') || m.score !== '1,234,567'))
            problems.push(name + ' missing long readout')
          if (m.label === 'loss' && m.contrast < 4.5) problems.push(name + ' low contrast ' + m.contrast)
          if (m.stale) problems.push(name + ' flock from the last run')
          for (const [i, b] of m.boxes.entries())
            for (const c of m.boxes.slice(0, i)) {
              if (b.id === c.id) continue
              if (b.left < c.right && b.right > c.left && b.top < c.bottom && b.bottom > c.top)
                problems.push(name + ' ' + b.id + ' over ' + c.id)
            }
          for (const b of m.boxes)
            if (b.hit || b.left < -1 || b.right > width + 1 || b.top < -1 || b.bottom > height + 1)
              problems.push(name + ' ' + b.id + ' ' + b.hit)
        }
      }
    }
  }
  await writeFile('clear.json', JSON.stringify(report, null, 2))
  return { checked, problems }
}
