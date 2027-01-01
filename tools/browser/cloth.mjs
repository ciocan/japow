// Cut a square of each cloth. Face it into a low sun. Compare
// the view beside the sun with the view across from it.
// The third swatch has the same dye on a smooth shell.
async (page) => {
  const { writeFile } = await import('node:fs/promises')
  const checked = [],
    problems = []
  page.on('pageerror', (e) => problems.push(e.message))
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('http://localhost:4173/?practice')
  await page.waitForFunction(() => window.japow, null, { polling: 100, timeout: 15000 })
  const rows = await page.evaluate(async () => {
    const { swatches } = await import('/tools/browser/swatch.js')
    const rows = []
    const { riderFs } = await import('/src/engine/rider.ts')
    // Use the roughness and finish of the actual pieces. Hold
    // the dye, shape, snow cover and light fixed on all three.
    const swatch = `
     float strip=floor(gl_FragCoord.x/24.0);
     vH=vec4(strip==2.0?3.0:strip,1.0,0.0,0.0);
     vBend=0.0;
     vP=eye.xyz-probe.xyz;
     vQ=vec3(0.05,strip==1.0?0.68:1.04,-0.131);
     vM=vec3(0,0,-1);
     vN=vec3(0,1,0);`
    const body = riderFs(false)
      .replace(/\bin (vec[34]|float) v/g, '$1 v')
      .replace('void main() {', 'uniform vec4 probe;\nuniform vec3 dyeTest;\nvoid main() {\n' + swatch)
      .replace('float shade = shadow1(toShadow(vP + n * 0.05));', 'float shade = probe.w;')
      .replace('if (shade > 0.0) shade = min(pastBody', 'if (false) shade = min(pastBody')
      .replace('if (piece == 3) s = glove(vQ, m);', 'if (piece == 3) s = jacket(vQ, m);')
      .replace('s.col = mix(s.col, vec3(0.80,', 'frost=0.0; s.col = dyeTest; s.col = mix(s.col, vec3(0.80,')
      .replace('finish(withFog(c, vP))', '(c*0.5)')
    for (const hook of [
      'float shade = probe.w;',
      '(c*0.5)',
      'if (false) shade',
      's.col = dyeTest;',
      'piece == 3) s = jacket',
    ])
      if (!body.includes(hook)) throw Error('missing swatch ' + hook)
    const { light, z, gl } = swatches(body, 24, 3, 1)
    for (const slope of [0.45, 0.51, 0.57]) {
      const take = light(slope)
      for (const dye of [
        [0.06, 0.06, 0.06],
        [0.24, 0.125, 0.061],
        [0.028, 0.051, 0.092],
      ]) {
        gl.uniform3fv(z.dyeTest, dye)
        const sample = (turn, sun) =>
          take(14, turn, sun).map((q) => {
            if (q.clip) throw Error('lost the dye')
            return q.y
          })
        rows.push({
          slope,
          dye,
          beam: sample(0, 1),
          side: sample(Math.PI, 1),
          shade: sample(0, 0),
          open: sample(Math.PI, 0),
        })
      }
    }
    return rows
  })
  for (const { slope, dye, beam, side, shade, open } of rows) {
    const shine = beam.map((q, i) => q - shade[i] - side[i] + open[i])
    const [shell, pants, smooth] = shine
    const key = slope + '-' + dye[0]
    if (pants >= -0.25 || shell < pants + 1 || smooth < shell + 4) problems.push([key, 'direction', shine])
    if (shade.some((q) => q < 1) || open.some((q) => q < 1)) problems.push([key, 'dark', shade, open])
    checked.push(key)
  }
  // Move the grid across a pixel. Its average must stay the same
  // as the fibres fall below the size of one pixel.
  const grid = await page.evaluate(async () => {
    const { swatches } = await import('/tools/browser/swatch.js')
    const { riderFs } = await import('/src/engine/rider.ts')
    const { HEAD } = await import('/src/engine/shaders.ts')
    const strip = riderFs(false).match(/float ripstop\(vec2 p\) \{[^}]+\}/)
    if (!strip) throw Error('missing weave')
    const shader =
      HEAD +
      strip[0] +
      `
      uniform vec4 probe;
      out vec4 paint;
      void main() {
        vec2 p = gl_FragCoord.xy / probe.y + probe.ww;
        paint = vec4(vec3(0.25 + 0.75 * ripstop(p)),1.0);
      }`
    const take = swatches(shader, 124, 1, 1).light(1)
    return [20, 8, 4, 3, 2, 1].map((pitch) => ({
      pitch,
      samples: [0, 0.07, 0.15, 0.25, 0.37, 0.49].map((phase) => take(pitch, 0, phase)[0]),
    }))
  })
  for (const { pitch, samples } of grid) {
    if (samples.some((p) => Math.abs(p.y - 63.75) > 0.75 || p.clip)) problems.push([pitch, 'dye', samples])
    if (pitch >= 8 && samples.some((p) => p.sd < 18)) problems.push([pitch, 'lost weave'])
    if (pitch <= 2 && samples.some((p) => p.sd > 0.1)) problems.push([pitch, 'flicker'])
    checked.push('grid-' + pitch)
  }
  await writeFile('weave.json', JSON.stringify(grid, null, 2))
  await writeFile('cloth.json', JSON.stringify(rows, null, 2))
  return { checked, problems }
}
