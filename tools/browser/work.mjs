// Playwright snippet for bun dev. Count calls into Blood, draws and uploads per frame.
// Set globalThis.JAPOW_TIMING to true to sample frame intervals instead, without the counters.
async (page) => {
  const timed = globalThis.JAPOW_TIMING === true
  const origin = 'http://localhost:' + (globalThis.JAPOW_PORT ?? 4173)
  const client = await fetch(origin + '/@vite/client')
  if (!client.ok || !client.headers.get('content-type')?.includes('javascript'))
    throw new Error('Use bun dev for this test.')

  // Keep the counters on a page of their own. The resort has several instances of one module.
  const p = await page.context().browser().newPage({ viewport: { width: 390, height: 844 } })
  try {
    const problems = []
    p.on('pageerror', (e) => problems.push(e.message))
    if (!timed) await p.addInitScript(() => {
      const proto = WebAssembly.Instance.prototype
      const original = Object.getOwnPropertyDescriptor(proto, 'exports')
      const cache = new WeakMap()
      Object.defineProperty(proto, 'exports', {
        ...original,
        get() {
          if (cache.has(this)) return cache.get(this)
          const exports = { ...original.get.call(this) }
          for (const [name, fn] of Object.entries(exports)) {
            if (typeof fn !== 'function' || !name.startsWith('jp_')) continue
            // Count calls from the page. A call from one Blood function to another stays inside the module.
            exports[name] = (...args) => {
              const c = window.jpCalls
              if (c) c[name] = (c[name] ?? 0) + 1
              return fn(...args)
            }
          }
          cache.set(this, exports)
          return exports
        },
      })

      // Trace real draws on the title. Merely linking a shader can leave
      // WebKit to compile it when we reach the first course flag.
      if (location.pathname !== '/') return
      const gl = WebGL2RenderingContext.prototype
      const use = gl.useProgram, draw = gl.drawElementsInstanced
      const frames = window.jpTitle = []
      const empty = () => ({ props: 0, close: 0, hidden: 0, depth: false })
      let frame = empty(), program
      gl.useProgram = function (next) {
        program = next
        const p = window.japow?.renderer.p
        if (p && next === p.patch.p)
          frame.depth = this.isEnabled(this.DEPTH_TEST) && this.getParameter(this.DEPTH_FUNC) === this.LEQUAL
        if (p && next === p.display.p) {
          frames.push(frame)
          frame = empty()
          if (frames.length === 3) {
            gl.useProgram = use
            gl.drawElementsInstanced = draw
          }
        }
        return use.call(this, next)
      }
      gl.drawElementsInstanced = function (...args) {
        const p = window.japow?.renderer.p
        if (p && program === p.prop.p) frame.props++
        if (p && program === p.close.p) {
          frame.close++
          if (this.getParameter(this.DEPTH_FUNC) === this.NEVER) {
            if (!this.isEnabled(this.DEPTH_TEST)) throw new Error('Hidden triangle drawn with the depth test off')
            frame.hidden += args[1] * args[4] / 3
          }
        }
        return draw.apply(this, args)
      }
    })

    const results = {}
    for (const path of ['', 'rusutsu', 'hirafu']) {
      const start = performance.now()
      await p.goto(origin + '/' + path)
      await p.waitForSelector(path ? '#app[data-screen=above]' : '#app[data-screen=title]', { timeout: 40000 })
      const readyMs = performance.now() - start
      if (!timed && !path) {
        const title = await p.waitForFunction(() => window.jpTitle?.length === 3 && window.jpTitle)
        const [first, ...later] = await title.jsonValue()
        if (!first.props || !first.close) throw new Error('Distant and close props must both draw on the first title frame')
        if (first.hidden > 1 || later.some(f => f.hidden)) throw new Error('Extra triangles on the title')
        if (![first, ...later].every(f => f.depth)) throw new Error('Wrong depth test after drawing props')
      }
      await p.click(path ? '#drop' : '#go')
      await p.waitForSelector('#app[data-screen=riding]', { timeout: 40000 })
      await p.waitForFunction(() => window.japow.game.hud.speed > 1)
      // Let the last scheduled frame finish before we take over the clock.
      await p.evaluate(() => {
        window.nextFrame = window.requestAnimationFrame.bind(window)
        window.requestAnimationFrame = () => 0
      })
      await p.waitForTimeout(100)
      results[path || 'run'] = await p.evaluate(async (timed) => {
        const { game, step, renderer, together, U, begin } = window.japow
        const { gl, hill } = renderer
        renderer.level = 0
        renderer.resize()
        const hud = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(game), 'hud').get
        let reads = 0
        if (!timed) Object.defineProperty(game, 'hud', {
          get() {
            reads++
            return hud.call(game)
          },
        })
        const dt = 1 / 60, frames = 60
        const tick = () => {
          step(dt)
          renderer.draw(game, dt)
        }

        // Count the data supplied by the page. A size alone reserves space and sends no data.
        // The marks in the snow and the shade near a wall both use two floats.
        const empty = () => ({ buffer: 0, trail: 0, patch: 0, walls: 0 })
        let draws = {}, uploads = empty(), program
        // Count the triangles submitted, including strips of snow and
        // full screen triangles. Compare every frame to the renderer.
        let calls = 0, triangles = 0
        const use = renderer.use
        if (!timed) renderer.use = (name) => {
          program = name
          return use(name)
        }
        const count = (name, add) => {
          if (timed) return
          const call = gl[name]
          gl[name] = function (...args) {
            add(...args)
            return call.apply(this, args)
          }
        }
        for (const name of ['drawArrays', 'drawArraysInstanced', 'drawElements', 'drawElementsInstanced']) {
          count(name, (...args) => {
            draws[program] = (draws[program] ?? 0) + 1
            calls++
            const n = name.startsWith('drawArrays') ? args[2] : args[1]
            const copies = name.endsWith('Instanced') ? args.at(-1) : 1
            if (args[0] === gl.TRIANGLES) triangles += (n / 3) * copies
            else if (args[0] === gl.TRIANGLE_STRIP) triangles += Math.max(n - 2, 0) * copies
            else throw Error('New primitive')
          })
        }
        count('bufferData', (_, data, usage, start = 0, length = 0) => {
          if (typeof data !== 'number') uploads.buffer += length ? length * data.BYTES_PER_ELEMENT : data.byteLength - start * data.BYTES_PER_ELEMENT
        })
        count('bufferSubData', (_, offset, data, start = 0, length = 0) => {
          // A count of zero in this WebGL overload uploads the rest of the buffer.
          if (data === game.inst && !length) throw Error('Empty instance list sent ' + data.byteLength + ' bytes')
          uploads.buffer += (length || data.length - start) * data.BYTES_PER_ELEMENT
        })
        count('texSubImage2D', (_, level, x, y, w, h, format, type, data) => {
          if (type !== gl.FLOAT || (format !== gl.RG && format !== gl.RGBA)) throw new Error('Unexpected texture')
          uploads[format === gl.RGBA ? 'patch' : data === game.trail ? 'trail' : 'walls'] += w * h * (format === gl.RG ? 8 : 16)
        })
        const means = (counts) => Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, v / frames]))
        const meanTotal = (counts) => Object.values(counts).reduce((a, b) => a + b, 0) / frames
        function validateCounts() {
          if (renderer.calls !== calls || renderer.tris !== triangles)
            throw Error(`Renderer reports ${renderer.calls} draws and ${renderer.tris} triangles, WebGL got ${calls} and ${triangles}`)
        }
        function validate(people) {
          if (gl.getError() !== gl.NO_ERROR || gl.isContextLost() || !renderer.calls) throw new Error('Bad sample')
          if (together && [...together.others.all.values()].filter((r) => r.here).length !== people)
            throw new Error('Wrong number of riders')
        }
        async function measure(people) {
          const ext = gl.getExtension('WEBGL_debug_renderer_info')
          const driver = ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
          const clock = () => new Promise(resolve => window.nextFrame(resolve))
          const cpu = [], submit = [], elapsed = []
          let last = await clock()
          for (let i = 0; i < frames; i++) {
            const start = performance.now()
            step(dt)
            const ready = performance.now()
            renderer.draw(game, dt)
            const done = performance.now()
            const now = await clock()
            cpu.push(ready - start)
            submit.push(done - ready)
            elapsed.push(now - last)
            last = now
          }
          validate(people)
          const stats = (values) => {
            values.sort((a,b) => a - b)
            return { p50: values[Math.ceil(frames * .5) - 1], p99: values[Math.ceil(frames * .99) - 1] }
          }
          const hardware = driver && !/software|swiftshader|llvmpipe|softpipe/i.test(driver)
          return {
            stepMs: stats(cpu),
            submitMs: hardware ? stats(submit) : null,
            intervalMs: hardware ? stats(elapsed) : null,
            overBudget: hardware ? elapsed.filter(ms => ms > 16.7).length : null,
            rideMemoryBytes: game.e.memory.buffer.byteLength,
            heapBytes: performance.memory?.usedJSHeapSize ?? null,
          }
        }
        async function sample(people = 0) {
          if (hill) {
            game.startHill()
            hill.scenery.reset()
            renderer.freshTrail = renderer.freshEye = true
          }
          tick()
          if (timed) return measure(people)
          reads = 0
          window.jpCalls = {}
          draws = {}
          uploads = empty()
          let used = 0, total = 0
          for (let i = 0; i < frames; i++) {
            calls = triangles = 0
            tick()
            total += triangles
            validateCounts()
            // One instance for buildings, then the turning wheels and the chairs and cabins in this picture.
            if (hill) used += 1 + hill.scenery.wheelCount + hill.scenery.sheaveCount + hill.scenery.hanging.reduce((a, b) => a + b, 0)
          }
          const counts = window.jpCalls
          window.jpCalls = null
          if (!Object.keys(counts).length) throw new Error('Missing counts')
          validate(people)
          const hooks = hill?.scenery.hooks
          const lifts = hooks && {
            capacityBytes: hooks.byteLength,
            usedBytes: (used / frames) * (hooks.byteLength / hill.scenery.starts.at(-1)),
          }
          return {
            total: meanTotal(counts), hudReads: reads / frames, lifts, calls: means(counts),
            drawCount: meanTotal(draws), triangles: total / frames, draws: means(draws), uploadBytes: means(uploads),
          }
        }
        if (!hill) {
          const { RIDING } = await import('/src/engine/layout.gen.ts')
          begin(RIDING, 4242)
        }
        const alone = await sample()
        if (!together) {
          if (!timed) {
            // An empty clearing can leave the scene without a single prop or shadow.
            const { D } = window.japow
            game.draws.fill(0, D.counts, D.puffs)
            calls = triangles = 0
            renderer.draw(game, 0)
            validateCounts()
            validate(0)
          }
          return { alone }
        }

        if (!timed) {
          calls = triangles = 0
          renderer.above(game)
          validateCounts()
          validate(0)
        }

        // Put 36 copies of the player's board ahead of them. One pose each, no network or new moves.
        const { pack } = await import('/src/engine/pose.ts')
        game.startHill()
        hill.scenery.reset()
        step(dt)
        const { x, z, dir } = game.hud
        const y = game.uni[U.org + 1] + game.uni[U.rider + 192 + 7]
        const pose = pack(game.uni, U.rider)
        const crowd = (names) => {
          const people = Array.from({ length: 36 }, (_, i) => ({ id: i + 1, name: names ? 'Test' + i : '', colour: i % 16 }))
          const moves = people.map(({ id }, i) => {
            const side = ((i % 6) - 2.5) * 1.6, ahead = 2 + Math.floor(i / 6) * 2
            const at = [x + Math.cos(dir) * side + Math.sin(dir) * ahead, y, z + Math.sin(dir) * side - Math.cos(dir) * ahead]
            return { id, age: 0, flags: 0, pose, at }
          })
          const now = Date.now()
          together.others.clear()
          together.others.frame({ type: 'frame', time: now >>> 0, gone: [], chairs: [], new: people, moves }, now)
          return sample(people.length)
        }
        const unnamed = await crowd(false), named = await crowd(true)
        if (!timed) {
          // Restore the snow's motion so all three pictures use exactly the same uniforms.
          const c = renderer.crowd, limit = c.limit
          const drift = new Uint8Array(game.e.memory.buffer, renderer.drift, game.e.jp_drift_size())
          const saved = drift.slice(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight
          const picture = (size) => {
            c.limit = size
            drift.set(saved)
            calls = triangles = 0
            renderer.draw(game, 0)
            validateCounts()
            const rgba = new Uint8Array(w * h * 4)
            gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, rgba)
            validate(36)
            return { rgba, calls: renderer.calls, triangles: renderer.tris }
          }
          const single = picture(1)
          for (const size of [Math.min(3, limit), limit]) {
            const group = picture(size)
            if (group.triangles !== single.triangles || group.rgba.some((v, i) => v !== single.rgba[i]))
              throw new Error('Grouping riders changed the picture')
            if (size > 1 && group.calls >= single.calls) throw new Error('Grouping saved no draws')
          }
        }
        return { alone, unnamed, named }
      }, timed)
      if (timed) results[path || 'run'].readyMs = readyMs
    }
    if (problems.length) throw new Error(problems.join('\n'))
    return results
  } finally {
    await p.close()
  }
}
