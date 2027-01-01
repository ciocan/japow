;(async () => {
  const $ = (s) => document.querySelector(s),
    wait = (ms) => new Promise((r) => setTimeout(r, ms))
  const report = async (...data) => {
    await fetch('http://127.0.0.1:4217/' + mode, { method: 'POST', body: JSON.stringify(data) })
  }
  const mode = new URLSearchParams(location.search).get('iosprobe')
  const delay = 80
  let where = 'load'
  const check = (test, msg) => {
    if (!test) throw Error(msg)
  }
  const until = async (f, stage, timeout = 60000) => {
    where = stage
    const end = Date.now() + timeout
    while (!f()) {
      check(Date.now() < end, 'timeout')
      await wait(60)
    }
  }
  const screen = async (name) => await until(() => $('#app')?.dataset.screen === name, 'screen ' + name)
  const click = async (selector) => {
    await until(() => $(selector)?.getBoundingClientRect()?.height > 0, selector)
    $(selector).click()
  }
  const bad = (ev) => report('error', where, ev.error?.name || ev.reason?.name || 'event')
  addEventListener('error', bad)
  addEventListener('unhandledrejection', bad)
  addEventListener('webglcontextlost', () => report('lost', where), true)
  const inspect = async (stage) => {
    const overlap = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
    const box = (sel) => $(sel)?.getBoundingClientRect()
    const problems = []
    if (stage === 'title') {
      for (const sel of ['#real', '#daily', '#go', '#title ul'])
        if (box(sel).bottom > innerHeight + 1) problems.push(sel + ' clipped')
    }
    if (stage.endsWith('-above') && overlap(box('#first header p'), box('#nick'))) problems.push('summary covered')
    if (stage.endsWith('-ride') || stage.endsWith('-chair')) {
      if (overlap(box('#minimap'), box('#pads>div:first-child'))) problems.push('minimap on left thumb')
      for (const hint of document.querySelectorAll('#pads>div>span')) {
        if (+getComputedStyle(hint).opacity < 0.1 || !hint.offsetHeight) continue
        const range = document.createRange()
        range.selectNodeContents(hint)
        for (const target of ['#map', '#above', '#skip']) {
          const at = box(target)
          if (at?.height && [...range.getClientRects()].some((r) => r.width && overlap(r, at)))
            problems.push(target + ' on thumb hint')
        }
      }
    }
    const seat = stage.endsWith('-chair')
    if (seat || /^(first|carve)-/.test(stage)) {
      // Safari's toolbars can leave only 280 CSS pixels for the game.
      // Check the rider in the current camera against the actual buttons.
      const { game, U, renderer } = window.japow
      const u = game.uni
      const view = renderer.gl.canvas.getBoundingClientRect()
      const margin = []
      const skip = box('#skip')
      const rings = [...document.querySelectorAll('#pads>div>svg')].map((i) => i.getBoundingClientRect())
      check(rings.length === 2 && rings.every((r) => r.width > 0), 'missing controls')
      const speed = $('#run-speed').parentElement.getBoundingClientRect()
      const points = [
        [2, 0, 1.66],
        [0, 0, 0.93],
        [16, 0, 0],
        [17, 0.76, 0],
        [18, -0.76, 0],
      ]
      if (!seat) points.push([1, 0, 1.1], [4, 0.532, 0.974, 0.178], [6, -0.532, 0.974, 0.178])
      for (const [bone, x, y, z = 0] of points) {
        const p = [0, 4, 8].map((row) => {
          const k = U.rider + 12 * bone + row
          return u[k] * x + u[k + 1] * y + u[k + 2] * z + u[k + 3]
        })
        const clip = (j) => p.reduce((sum, v, i) => sum + u[U.view + j + 4 * i] * v, u[U.view + j + 12])
        const depth = clip(3)
        const cx = view.left + (view.width * (1 + clip(0) / depth)) / 2
        const cy = view.top + (view.height * (1 - clip(1) / depth)) / 2
        check(depth > 0 && cx > 0 && cy > 0 && cx < innerWidth && cy < innerHeight, 'rider outside view')
        if (seat) {
          for (const b of [skip, speed]) margin.push(Math.max(b.left - cx, cx - b.right, b.top - cy, cy - b.bottom))
        } else {
          for (const b of rings)
            margin.push(Math.hypot(cx - b.left - b.width / 2, cy - b.top - b.height / 2) - b.width / 2)
        }
      }
      const clear = Math.min(...margin)
      if (seat) {
        await report('seat', stage, clear, skip.height)
        check(clear > 4 && skip.height >= 44, 'lift controls over rider')
      } else {
        await report('rings', stage, clear)
        check(clear > 4, 'thumb over rider')
      }
    }
    await report('layout', stage, problems)
  }
  // The starting gate casts its shadow left. The strip to the
  // right stays in the sun, even in the shortest Safari viewport.
  const daylight = async (g, r) => {
    r.draw(g, 0)
    const gl = r.gl,
      w = gl.drawingBufferWidth,
      h = gl.drawingBufferHeight
    const width = Math.floor(w * 0.15)
    const pixels = new Uint8Array(4 * width)
    const sun = []
    for (const row of [0.07, 0.15, 0.28, 0.36, 0.46]) {
      gl.readPixels(Math.floor(w * 0.63), Math.floor(h * row), width, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      let bright = 0
      for (let x = 0; x < width; x++) if (pixels[4 * x] >= 160) bright++
      sun.push(Math.round((100 * bright) / width))
    }
    await report('light', r.manualDepth, ...sun)
    check(Math.min(...sun) >= 65, 'no light on the open run')
  }
  const frame = async (stage) => {
    where = stage
    await wait(450)
    await inspect(stage)
    const { game, renderer: r } = window.japow
    check(!r.gl.isContextLost() && r.gl.getError() === r.gl.NO_ERROR, 'WebGL error')
    check(r.calls > 0 && r.tris > 0 && game.uni.every(Number.isFinite), 'bad frame')
    check(!r.hill || r.hill.scenery.groundTiles(), 'missing ground')
    await report('frame', stage, innerWidth, innerHeight, r.calls, r.tris, r.level)
    await wait(delay)
  }
  try {
    await report(
      'start',
      mode,
      innerWidth,
      innerHeight,
      navigator.maxTouchPoints,
      /iPhone/.test(navigator.userAgent),
      typeof navigator.gpu,
    )
    if (mode === 'dual') {
      await screen('title')
      const { PRACTICE } = await import('/src/engine/module.ts')
      const { game, renderer, begin, input } = window.japow
      await click('#go')
      await screen('riding')
      // Waiting for the test runner to rotate the phone can take
      // longer than a whole run. Keep the rider on the same line.
      begin(PRACTICE, 4242)
      const touches = new Set()
      let together = false,
        travel = 0,
        other = 0,
        hidden = null,
        returned = null
      const canvas = renderer.gl.canvas
      const hand = (e) => {
        if (!e.isTrusted || e.pointerType !== 'touch' || e.target !== canvas) return
        if (e.type === 'pointerdown') touches.add(e.pointerId)
        if (e.type !== 'pointerdown' && e.type !== 'pointermove') touches.delete(e.pointerId)
        const { left, right } = input
        if (left && right && left.id !== right.id && touches.has(left.id) && touches.has(right.id)) {
          together = true
          travel = Math.max(travel, Math.abs(left.x - left.x0))
          other = Math.max(other, Math.abs(right.x - right.x0))
        }
      }
      for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) addEventListener(type, hand)
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) hidden = game.hud.clock
        else if (hidden !== null) returned = game.hud.clock
      })
      const view = (landscape) =>
        innerWidth > innerHeight === landscape && Math.abs(renderer.aspect - innerWidth / innerHeight) < 0.02
      await until(() => view(false) && game.hud.metres > 1, 'dual start')
      await daylight(game, renderer)
      await frame('narrow')
      await until(() => view(true), 'rotate to landscape')
      await report('hands', together, travel, other, touches.size, !!input.left, !!input.right)
      check(together && travel > 5 && other > 5, 'separate thumbs')
      check(!touches.size && !input.left && !input.right, 'stuck after rotation')
      check($('#app').dataset.screen === 'riding', 'stopped on rotation')
      await frame('wide')
      await until(() => returned !== null, 'home and return')
      check(hidden > 0 && returned === hidden, 'moved in the background')
      await screen('paused')
      await frame('back')
      check(game.hud.clock === hidden, 'did not hold the pause')
      await report('held', hidden, returned, game.hud.clock)
      await click('#resume')
      await screen('riding')
      await until(() => game.hud.clock > hidden && view(false), 'back in portrait')
      await frame('narrow-again')
      await report('done', innerWidth, innerHeight)
      return
    }
    if (mode === 'native') {
      await screen('title')
      await frame('native-title')
      let downs = 0,
        moves = 0,
        jump = false,
        turn = false
      addEventListener(
        'pointerdown',
        (e) => {
          if (e.isTrusted && e.pointerType === 'touch' && e.target === window.japow?.renderer.gl.canvas) downs++
        },
        true,
      )
      addEventListener(
        'pointermove',
        (e) => {
          if (e.isTrusted && e.pointerType === 'touch') moves++
        },
        true,
      )
      const timer = setInterval(() => {
        const j = window.japow
        if (!j) return
        turn ||= !!j.input.left && Math.abs(j.input.left.x - j.input.left.x0) > 5
        jump ||= !!j.game.hud.air
      }, 16)
      await screen('riding')
      await until(() => window.japow.game.hud.metres > 1, 'moving')
      await frame('native-riding')
      await screen('paused')
      clearInterval(timer)
      await report('input', downs, moves, jump, turn)
      await screen('riding')
      await frame('native-resume')
      check(downs >= 2 && moves > 0 && jump && turn, 'missing action')
      await report('done', innerWidth, innerHeight)
      return
    }
    const leave = async (selector) => {
      await click(selector)
      await until(() => $('#resorts') && !window.japow, 'leave')
    }
    await screen('title')
    await frame('title')
    await click('#go')
    await screen('riding')
    await until(() => window.japow.game.hud.metres > 4, 'moving')
    await frame('run')
    await click('#pause')
    await screen('paused')
    await click('#resume')
    await screen('riding')
    await click('#pause')
    await screen('paused')
    // Drive the same two edges as carving.mjs while the animation
    // loop is paused. Use the real input rounding and chase view.
    {
      const { PRACTICE, RUN, M } = await import('/src/engine/module.ts')
      const { begin, game, renderer, show, step, input, U } = window.japow
      const take = input.take
      begin(PRACTICE, 4242)
      show('riding')
      try {
        await screen('riding')
        // Keep the first season's two exact crossings. The new
        // contact model changes edge one frame earlier on both turns.
        for (const reference of [true, false]) {
          if (reference) {
            game.start(4242, PRACTICE + RUN)
            for (let n = 0; ; n++) {
              const k = game.prepare(true)
              if (k === -2) break
              if (k >= 0) renderer.strip(k, game.stage)
              check(n < 5000, 'unfinished mountain')
            }
          } else begin(PRACTICE, 4242)
          const measure = (kind, ...v) => report(reference ? 'first-' + kind : kind, ...v)
          const marks = new Map([
            [42, 'toe'],
            [reference ? 73 : 72, 'to-heel'],
            [110, 'heel'],
            [reference ? 136 : 135, 'to-toe'],
          ])
          for (let t = -154; t <= 136; t++) {
            input.take = () => ({
              steer: t < 0 ? 0 : Math.floor(t / 63) % 2 === 0 ? 0.92 : -0.92,
              hold: 0,
              flags: 0,
            })
            step(1 / 60)
            if (!reference && t === -124) await daylight(game, renderer)
            if (!marks.has(t)) continue
            const at = marks.get(t)
            where = (reference ? 'first-' : 'carve-') + at
            const h = game.hud
            check(!(h.air || h.skid || h.grind || h.tumble) && h.groom > 0.92, 'lost the arc')
            const b = game.uni
            const joint = (bone, x, y, z) =>
              [0, 4, 8].map((row) => {
                const k = U.rider + bone * 12 + row
                return b[k] * x + b[k + 1] * y + b[k + 2] * z + b[k + 3]
              })
            const along = (side) =>
              joint(side > 0 ? 8 : 10, side * 0.2419, 0.4842, 0.1571).reduce(
                (sum, d, i) => sum + b[U.rider + 16 * 12 + i * 4] * d,
                0,
              )
            if (at.startsWith('to-')) {
              const gap = along(1) - along(-1)
              check(Math.abs(h.lean) < 0.06 && gap > 0.2 && gap < 0.39, 'knees at edge change')
              await measure('gap', at, gap, t, h.lean)
            } else {
              const side = at === 'toe' ? 1 : -1
              check(h.laid > 0.8 && h.lean * side > 1, 'missed apex')
              // The outside arm folds by the jacket. The glove on
              // the other side is down by the board.
              const p = game.motion()
              const wrist = (s) => joint(s > 0 ? 4 : 6, 0.532 * s, 0.974, 0.178)
              const above = (a, c) => a.reduce((v, d, k) => v + (d - c[k]) * p[M.nx + k], 0)
              const raised = above(wrist(side), joint(2, 0, 1.44, -0.01))
              const low = above(wrist(-side), joint(16, 0, 0, 0))
              check(raised < 0.06 && low > -0.11 && low < 0.07, 'hand position')
              await measure('glove', at, raised, low, t, h.lean)
            }
            renderer.freshEye = renderer.freshTrail = true
            renderer.draw(game, 1 / 60)
            await frame(where)
          }
        }
      } finally {
        input.take = take
        show('paused')
        await screen('paused')
      }
    }
    await click('#paused #leave')
    await screen('title')
    await click('#real')
    for (const name of ['rusutsu', 'hirafu']) {
      const open = async () => {
        await click('#resorts p a[href="/' + name + '"]')
        await screen('above')
      }
      await open()
      await frame(name + '-above')
      await leave('#first a[href="/resorts"]')
      await open()
      await click('#drop')
      await screen('riding')
      await until(() => window.japow.game.hud.speed > 1, 'drop moving')
      await frame(name + '-ride')
      const { together, game, renderer, U, step, input } = window.japow
      const { pack } = await import('/src/engine/pose.ts')
      {
        const { x, z, dir } = game.hud,
          y = game.uni[U.org + 1] + game.uni[U.rider + 192 + 7],
          now = Date.now()
        const pose = pack(game.uni, U.rider)
        together.others.frame(
          {
            type: 'frame',
            time: now >>> 0,
            gone: [],
            chairs: [],
            new: [{ id: 7, colour: 2, name: '' }],
            moves: [{ id: 7, age: 0, flags: 0, pose, at: [x + Math.cos(dir) * 1.15, y, z + Math.sin(dir) * 1.15] }],
          },
          now,
        )
        step(1 / 60)
        renderer.draw(game, 1 / 60)
        check(
          renderer.crowd.drawn.some((d) => d.seen && d.bones.every(Number.isFinite)),
          'no nearby rider',
        )
        await report('pass', name + '-pair')
        together.others.clear()
      }
      where = name + ' boarding'
      // The same starting place as the lift label on the map. Stop
      // the display clock while stepping to the exact loading pictures.
      await click('#pause')
      await screen('paused')
      const { show } = window.japow
      const { lineup } = await import('/src/engine/resort.ts')
      const lift = game.map.lifts[0]
      const { line, gauge } = lift
      const launch = lineup(
        game.map,
        game.map.names.find((p) => p.lift && p.text === lift.name),
      )
      const dir = Math.atan2(line.at(-3) - line[0], line[2] - line.at(-1))
      const x = line[0] + (Math.cos(dir) * gauge) / 2,
        z = line[2] + (Math.sin(dir) * gauge) / 2
      const take = input.take,
        before = together.before
      const still = async (stage) => {
        renderer.freshEye = renderer.freshTrail = true
        renderer.draw(game, 1 / 60)
        await frame(name + '-' + stage)
      }
      const walk = () => {
        const h = game.hud
        const a = Math.atan2(x + Math.sin(dir) * 24 - h.x, h.z - z + Math.cos(dir) * 24) - h.dir
        const brake = h.speed > 2.5
        return {
          steer: Math.max(-1, Math.min(1, Math.atan2(Math.sin(a), Math.cos(a)) * 2)),
          hold: brake ? 2 : 0,
          flags: brake ? 32 : 0,
        }
      }
      try {
        together.before = () => {}
        game.startHill(launch.x, launch.z, launch.dir)
        renderer.hill.scenery.reset()
        game.setLifts(1000 * (12 / lift.creep - 1.23), true)
        show('riding')
        await screen('riding')
        input.take = walk
        for (let i = 0; i < 108; i++) step(1 / 60)
        check(game.onFoot && game.hud.chair < 0 && game.aboard < 0, 'queued with both feet in')
        await still('queue')
        for (let i = 0; i < 2400 && game.hud.chair < 0; i++) step(1 / 60)
        check(game.hud.chair >= 0 && game.aboard >= 0, 'boarding')
        input.take = () => ({ steer: 0, hold: 0, flags: 0 })
        for (let i = 0; i < 12; i++) step(1 / 60)
        await still('load')
        for (let i = 0; i < 480; i++) step(1 / 60)
        await until(() => $('#skip')?.getBoundingClientRect()?.height > 0, 'skip')
        await still('chair')
        const skip = $('#skip').getBoundingClientRect(),
          speed = $('#run-speed').parentElement.getBoundingClientRect()
        check(
          skip.height > 0 && speed.height > 0 && (skip.bottom <= speed.top || speed.bottom <= skip.top),
          'button overlap',
        )
        const was = game.aboard
        await click('#skip')
        await until(() => game.aboard > was + 1, 'skip ahead')
        for (let i = 0; i < 2400 && game.hud.chair >= 0; i++) step(1 / 60)
        check(game.hud.chair < 0 && game.aboard < 0, 'get off')
        for (let i = 0; i < 16; i++) step(1 / 60)
        check(game.onFoot && game.hud.speed > 0 && !game.hud.tumble, 'missed ramp')
        await still('slide')
        for (let i = 0; i < 720 && game.onFoot; i++) step(1 / 60)
        check(!game.onFoot && game.hud.chair < 0 && !game.hud.tumble, 'did not clear ramp')
        await still('away')
      } finally {
        together.before = before
        input.take = take
        show('paused')
        await screen('paused')
      }
      await leave('#paused #leave')
      await report('pass', name + '-exit')
    }
    await report('done', innerWidth, innerHeight)
  } catch (e) {
    await report('FAIL', where, e.name, e.message?.slice(0, 70), $('#app')?.dataset.screen)
  }
})()
