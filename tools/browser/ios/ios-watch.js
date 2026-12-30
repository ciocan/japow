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
    if (stage.endsWith('-above') && overlap(box('#first header p'), box('#nick')))
      problems.push('summary covered')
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
    await report('layout', stage, problems)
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
          if (e.isTrusted && e.pointerType === 'touch' && e.target === window.japow?.renderer.gl.canvas)
            downs++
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
            moves: [
              { id: 7, age: 0, flags: 0, pose, at: [x + Math.cos(dir) * 1.15, y, z + Math.sin(dir) * 1.15] },
            ],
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
      const { line, gauge } = game.map.lifts[0]
      const dir = Math.atan2(line.at(-3) - line[0], line[2] - line.at(-1))
      const x = line[0] + (Math.cos(dir) * gauge) / 2,
        z = line[2] + (Math.sin(dir) * gauge) / 2
      game.startHill(x - 2 * Math.sin(dir), z + 2 * Math.cos(dir), dir)
      renderer.hill.scenery.reset()
      const take = input.take
      input.take = () => {
        const h = game.hud
        const a = Math.atan2(x + Math.sin(dir) * 24 - h.x, h.z - z + Math.cos(dir) * 24) - h.dir
        return {
          steer: Math.max(-1, Math.min(1, Math.atan2(Math.sin(a), Math.cos(a)) * 2)),
          hold: h.speed > 2.5 ? 2 : 0,
          flags: 0,
        }
      }
      try {
        for (let i = 0; i < 2400 && game.hud.chair < 0; i++) step(1 / 60)
      } finally {
        input.take = take
      }
      check(game.hud.chair >= 0 && game.aboard >= 0, 'boarding')
      await until(() => $('#skip')?.getBoundingClientRect()?.height > 0, 'skip')
      await frame(name + '-chair')
      const skip = $('#skip').getBoundingClientRect(),
        speed = $('#run-speed').parentElement.getBoundingClientRect()
      check(
        skip.height > 0 && speed.height > 0 && (skip.bottom <= speed.top || speed.bottom <= skip.top),
        'button overlap',
      )
      await click('#skip')
      await wait(300)
      for (let i = 0; i < 2400 && game.hud.chair >= 0; i++) step(1 / 60)
      await until(() => game.hud.chair < 0, 'get off')
      await click('#pause')
      await screen('paused')
      await leave('#paused #leave')
      await report('pass', name + '-exit')
    }
    await report('done', innerWidth, innerHeight)
  } catch (e) {
    await report('FAIL', where, e.name, e.message?.slice(0, 70), $('#app')?.dataset.screen)
  }
})()
