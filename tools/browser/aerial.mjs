// The overview uses two surveys. Check where the fine one meets the
// country around it and that putting a finger on a run still hits it.
async (page) => {
  const { writeFile, mkdir } = await import('node:fs/promises')
  const problems = [],
    rows = [],
    checked = []
  await mkdir('tools/shots', { recursive: true })
  page.on('pageerror', (e) => problems.push(e.message))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const sizes = [
    [390, 844],
    [844, 390],
    [1440, 900],
    [390, 699],
    [844, 280],
  ]
  for (const name of ['rusutsu', 'hirafu']) {
    for (const [width, height] of sizes) {
      const test = name + '-' + width + 'x' + height
      await page.setViewportSize({ width, height })
      await page.goto('http://localhost:4173/' + name)
      await page.waitForSelector('#app[data-screen=above]', { timeout: 40000 })
      await page.waitForFunction(() => getComputedStyle(document.getElementById('white')).opacity === '0')
      const { image, info } = await page.evaluate(async () => {
        const { project, hit } = await import('/src/engine/overview.ts')
        const { heightAt } = await import('/src/engine/resort.ts')
        const { HEAD } = await import('/src/engine/shaders.ts')
        const mapSource = await import('/src/engine/shaders/map.glsl?raw')
        const vertex = await import('/src/engine/shaders/ground.vert.glsl?raw')
        const { renderer: r, game: g, U } = window.japow
        const { gl, canvas, hill } = r,
          { map } = hill
        const ground = HEAD + mapSource.default + vertex.default
        // Mark the actual perimeter in green, at the same lens setting
        // and level of detail. Never use a second map for this measurement.
        r.add({ edgeTest: [ground, HEAD + 'out vec4 o; void main(){o=vec4(0,1,0,1);}'] })
        const main = r.p.ground
        const draw = hill.draw
        const skip = () => {}
        const width = (map.cols - 1) * map.step,
          depth = (map.rows - 1) * map.step
        const quantile = (a, p) => a[Math.floor((a.length - 1) * p)]
        const mean = (a) => a.reduce((s, n) => s + n, 0) / a.length
        const at = (i) => Array.from(g.uni.subarray(i, i + 3))
        const eye = at(U.eye).map((v, i) => v + g.uni[U.org + i])
        const k = U.basis
        const camera = { eye, right: at(k), up: at(k + 4), ahead: at(k + 8), tan: g.uni[k + 3] }
        if (!(g.uni[U.hole] > g.uni[U.hole + 1])) throw Error('Missing view from above')
        const { width: w, height: h } = canvas
        const render = () => {
          r.above(g)
          const b = new Uint8Array(4 * w * h)
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b)
          if (gl.getError() || gl.isContextLost()) throw Error('Missing ground')
          return b
        }
        let terrain, beyond, mask, image
        const fog = g.uni[U.sky + 15]
        try {
          terrain = render()
          image = canvas.toDataURL('image/png').split(',')[1]
          hill.draw = skip
          beyond = render()
          hill.draw = draw
          r.p.ground = r.p.edgeTest
          mask = render()
        } finally {
          r.p.ground = main
          hill.draw = draw
        }
        const view = g.uni.subarray(U.view, U.view + 16)
        const [ox, oy, oz] = g.uni.subarray(U.org, U.org + 3)
        const pin = (x, z) => project(view, x - ox, heightAt(map, x, z) - oy, z - oz)
        const errors = [],
          metres = [],
          borders = []
        // Cast a ray from the rendered camera through each map label and
        // drop point. The same survey must give back the same place.
        for (const label of map.names) {
          for (const { x, z } of [label, label.from]) {
            borders.push(Math.min(x - map.x0, z - map.z0, map.x0 + width - x, map.z0 + depth - z))
            const p = pin(x, z)
            const surface = hit(map, camera, r.aspect, p.x, p.y)
            if (!surface || !(p.w > 0)) throw Error('Lost a run on the map')
            const screen = pin(surface.x, surface.z)
            errors.push(Math.hypot(((screen.x - p.x) * w) / 2, ((screen.y - p.y) * h) / 2))
            metres.push(Math.hypot(surface.x - x, surface.z - z))
          }
        }
        const green = (i) => mask[i + 1] > Math.max(mask[i], mask[i + 2]) + 64
        const difference = (i) =>
          (Math.abs(terrain[i] - beyond[i]) +
            Math.abs(terrain[i + 1] - beyond[i + 1]) +
            Math.abs(terrain[i + 2] - beyond[i + 2])) /
          3
        const rim = [],
          detail = [],
          light = []
        // From the outside in, one sample on each side per scan line.
        const side = (first, step, n) => {
          for (let k = 0; k < n; k++) {
            const i = first + k * step
            if (!green(i)) continue
            if (k > 0 && k + 8 < n && green(i + 8 * step)) {
              rim.push(difference(i))
              detail.push(difference(i + 8 * step))
            }
            return
          }
        }
        for (let x = 0; x < w; x++) {
          side(x * 4, w * 4, h)
          side((w * (h - 1) + x) * 4, -w * 4, h)
        }
        for (let y = 0; y < h; y++) {
          side(y * w * 4, 4, w)
          side(((y + 1) * w - 1) * 4, -4, w)
        }
        for (let i = 0; i < mask.length; i += 4)
          if (green(i)) light.push((54 * terrain[i] + 183 * terrain[i + 1] + 19 * terrain[i + 2]) / 256)
        light.sort((a, b) => a - b)
        rim.sort((a, b) => a - b)
        const low = quantile(light, 0.1),
          high = quantile(light, 0.9)
        const info = {
          places: errors.length,
          step: map.step,
          worstPixel: Math.max(...errors),
          worstPlace: Math.max(...metres),
          minInset: Math.min(...borders),
          fog,
          w,
          h,
          area: light.length,
          span: [width, depth],
          altitude: eye[1],
          edges: rim.length,
          edge: mean(rim),
          p90: quantile(rim, 0.9),
          interior: mean(detail),
          low,
          high,
          contrast: high - low,
        }
        return { image, info }
      })
      rows.push({ test, ...info })
      await writeFile('tools/shots/aerial-' + test + '.png', Buffer.from(image, 'base64'))
      const expected = name === 'rusutsu' ? 114 : 62
      if (!(info.places === expected && info.worstPixel < 1 && info.worstPlace < info.step / 4 && info.minInset > 110))
        problems.push(test + ' moved a start')
      // Limit the step at the seam to four levels out of 255. Require
      // real detail inside the map so an empty hill cannot pass.
      if (!(info.area > 10000 && info.edges > 350 && info.edge < 4 && info.interior > info.edge && info.contrast > 55))
        problems.push(test + ' lost the edge of the survey')
      checked.push(test)
    }
  }
  await writeFile('aerial.json', JSON.stringify(rows, null, 2))
  return { checked, problems }
}
