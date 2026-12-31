// Playwright smoke test against the dev server. Exercise a fresh page and the links that keep the same page alive.
async (page) => {
  const port = globalThis.JAPOW_PORT ?? 4173
  // A production build ignores the local socket address.
  const client = await fetch(`http://localhost:${port}/@vite/client`)
  if (!client.ok || !client.headers.get('content-type')?.includes('javascript'))
    throw new Error('Use bun dev for this test.')
  const problems = [], checked = []
  let resorts = 0
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text())
  })
  page.on('request', (r) => {
    if (/\/resort(?:-[\w-]+)?\.wasm$/.test(new URL(r.url()).pathname) && r.resourceType() === 'fetch') resorts++
  })
  const shows = (screen) => page.waitForSelector(`#app[data-screen="${screen}"]`, { timeout: 40000 })
  const pause = async () => {
    await page.keyboard.press('p')
    await shows('paused')
  }
  const leave = async (link) => {
    // Leaving from above used to keep the canvas controls and the old game alive.
    const canvas = await page.evaluateHandle(() => window.japow.renderer.gl.canvas)
    await page.click(link)
    await page.waitForSelector('#resorts')
    await page.waitForFunction((c) => !window.japow && !c.style.cursor, canvas, { timeout: 5000 })
    await canvas.dispose()
  }
  for (const [width, height] of [[844, 280], [390, 699], [390, 844], [844, 390], [1440, 900]]) {
    await page.setViewportSize({ width, height })
    const layout = async (stage) => {
      const bad = await page.evaluate((stage) => {
        const box = (selector) => document.querySelector(selector).getBoundingClientRect()
        const overlap = (a,b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
        if (stage === 'title') {
          return ['#go','#daily','#real','#title ul'].filter((s) => box(s).bottom > innerHeight + 1)
        }
        if (stage.endsWith('-above')) return overlap(box('#first header p'),box('#nick')) ? ['mountain summary'] : []
        const pads = document.querySelector('#pads')
        if (!pads.getClientRects().length || !document.querySelector('#minimap')) return []
        const issues = []
        if (overlap(box('#minimap'),box('#pads>div:first-child'))) issues.push('small map on left thumb')
        for (const hint of pads.querySelectorAll(':scope>div>span')) {
          if (!hint.offsetHeight || !pads.hasAttribute('data-new')) continue
          // The box is wider than the letters. Only the letters must clear the buttons.
          const text = document.createRange()
          text.selectNodeContents(hint)
          for (const target of ['#map','#above','#skip']) {
            const b = box(target)
            if (b.height && [...text.getClientRects()].some((r) => r.width && overlap(r,b))) issues.push(target + ' on hint')
          }
        }
        return issues
      },stage)
      if (bad.length) problems.push(stage + ' at ' + width + 'x' + height + ' ' + bad.join(', '))
    }
    const check = async (name) => {
      // The resort labels appear while the snow is still fading in.
      await page.waitForFunction(() => getComputedStyle(document.getElementById('white')).opacity === '0')
      await layout(name)
      const bad = await page.evaluate(() => {
        const { renderer: r, game } = window.japow
        if (r.gl.isContextLost() || r.gl.getError() !== r.gl.NO_ERROR) return 'WebGL error'
        if (!r.calls || !r.tris || !game.uni.every(Number.isFinite)) return 'bad frame'
        if (r.hill && !r.hill.scenery.groundTiles()) return 'no ground'
      })
      if (bad) problems.push(`${name} at ${width}: ${bad}`)
      await page.screenshot({path: `tools/shots/engine-${name}-${width}x${height}.png`})
      checked.push(`${name} at ${width}x${height}`)
    }
    const before = resorts
    await page.goto(`http://localhost:${port}/`)
    await shows('title')
    await page.waitForFunction(() => getComputedStyle(document.querySelector('#title')).opacity === '1')
    await layout('title')
    await page.screenshot({path: `tools/shots/engine-title-${width}x${height}.png`})
    await page.click('#go')
    await shows('riding')
    await page.waitForFunction(() => window.japow.game.hud.metres > 4)
    await check('run')
    await pause()
    await page.click('#resume')
    await shows('riding')
    await pause()
    await page.click('#paused #leave')
    await shows('title')
    if (resorts !== before) problems.push('main run fetched resort.wasm')
    await page.click('#real')
    await page.waitForSelector('#resorts')
    for (const name of ['rusutsu', 'hirafu']) {
      const open = async () => {
        await page.click(`#resorts p a[href="/${name}"]`)
        await shows('above')
      }
      await open()
      await check(name + '-above')
      await leave('#first a[href="/resorts"]')
      await open()
      await page.click('#drop')
      await shows('riding')
      await page.waitForFunction(() => window.japow.game.hud.speed > 1)
      await check(name)
      // Loop a pose back on this page. No connection or message to a live server.
      const drawn = await page.evaluate(async () => {
        const {together, game, renderer, U, step} = window.japow
        const {pack} = await import('/src/engine/pose.ts')
        const {x,z,dir} = game.hud
        const board = U.rider + 192
        const y = game.uni[U.org+1] + game.uni[board+7]
        const now = Date.now()
        const pose = pack(game.uni,U.rider)
        together.others.frame({type:'frame',time:now>>>0,gone:[],chairs:[],
          new:[{id:7,colour:2,name:''}],
          moves:[{id:7,age:0,flags:0,pose,at:[x+Math.cos(dir)*1.15,y,z+Math.sin(dir)*1.15]}]},now)
        step(1/60)
        renderer.draw(game,1/60)
        return renderer.crowd.drawn.some(d => d.seen && d.bones.every(Number.isFinite))
      })
      if (!drawn) problems.push('no nearby rider at ' + name)
      await check(name+'-pair')
      await page.evaluate(() => window.japow.together.others.clear())
      // Move to the first lift with a straight run into the queue. Ride the actual clock and cable.
      const boarded = await page.evaluate(() => {
        const {game, renderer, step, input} = window.japow
        const {line, gauge} = game.map.lifts[0]
        const dir = Math.atan2(line.at(-3) - line[0], line[2] - line.at(-1))
        const x = line[0] + Math.cos(dir) * gauge / 2, z = line[2] + Math.sin(dir) * gauge / 2
        game.startHill(x - 2 * Math.sin(dir), z + 2 * Math.cos(dir), dir)
        renderer.hill.scenery.reset()
        const take = input.take
        input.take = () => {
          const h = game.hud
          const a = Math.atan2(x + Math.sin(dir) * 24 - h.x, h.z - z + Math.cos(dir) * 24) - h.dir
          const brake = h.speed > 2.5
          return {steer: Math.max(-1, Math.min(1, Math.atan2(Math.sin(a), Math.cos(a)) * 2)), hold: brake ? 2 : 0, flags: brake ? 32 : 0}
        }
        try {
          for (let i = 0; i < 2400 && game.hud.chair < 0; i++) step(1 / 60)
        } finally {
          input.take = take
        }
        return game.hud.chair >= 0 && game.aboard >= 0
      })
      if (!boarded) problems.push(`could not board at ${name}`)
      else {
        await page.waitForSelector('#skip')
        const clear = await page.evaluate(() => {
          const skip = document.querySelector('#skip').getBoundingClientRect()
          const speed = document.querySelector('#run-speed').parentElement.getBoundingClientRect()
          return skip.height > 0 && speed.height > 0 && (skip.bottom <= speed.top || speed.bottom <= skip.top)
        })
        if (!clear) problems.push('lift button covers speed at ' + name + ' ' + width)
        const thumb = await page.evaluate(() => {
          const box = document.querySelector('#skip').getBoundingClientRect()
          if (box.height < 44 || box.bottom > innerHeight || box.left < 0 || box.right > innerWidth) return false
          return [...document.querySelectorAll('#pads>div')].every((pad) => {
            const b = pad.getBoundingClientRect()
            return !b.width || box.right <= b.left || box.left >= b.right || box.bottom <= b.top || box.top >= b.bottom
          })
        })
        if (!thumb) problems.push('lift button too small or on a thumb at ' + name + ' ' + width)
        await check(name + '-chair')
        await page.click('#skip')
        await page.evaluate(() => {
          const {game,step} = window.japow
          for(let i=0;i<2400 && game.hud.chair>=0;i++) step(1/60)
        })
        await page.waitForFunction(() => window.japow.game.hud.chair < 0, null, {timeout: 40000})
      }
      await page.keyboard.press('o')
      await shows('above')
      await page.keyboard.press('Tab')
      await page.keyboard.press('Enter')
      await shows('riding')
      await pause()
      await leave('#paused #leave')
    }
    if (resorts === before) problems.push('resorts did not fetch resort.wasm')
  }
  return { problems, checked }
}
