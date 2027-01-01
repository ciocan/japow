// Compare the same square of loose snow, pressed snow and the
// polished cut in a piste. Turn round the reflection of the sun.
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
    const { stripFs } = await import('/src/engine/shaders.ts')
    const raw = stripFs(false)
    const source = raw
      .slice(0, raw.indexOf('in vec3 vP;'))
      .replace('vec3 shadeSnow(', 'uniform vec4 probe;\nvec3 shadeSnow(')
      .replace('vec3 toEye = eye.xyz - p;', 'vec3 toEye = probe.xyz;')
    if (!source.includes('vec3 toEye = probe.xyz;')) throw Error('missing view')
    const fragment =
      source +
      `
     out vec4 o;
     void main(){
       vec2 grid=gl_FragCoord.xy/112.0;
       vec2 at=fract(grid)*1.12;
       vec3 p=vec3(at.x+3.18,0.0,at.y+2.6);
       float sun=1.0-floor(grid.x);
       float hard=step(1.0,grid.y);
       float wear=step(2.0,grid.y)*0.82;
       vec3 col=shadeSnow(p,vec3(0.,1.,0.),sun,1.0,0.0,wear,hard,at.x-0.58);
       o=vec4(col*0.25,1.0);
     }`
    const { light } = swatches(fragment, 112, 2, 3)
    for (const slope of [0.26, 0.52, 0.77]) {
      const sample = light(slope)
      for (const dist of [2.4, 8.0, 17.0]) {
        rows.push({ slope, dist, beam: sample(dist, 0), glance: sample(dist, 0.4), off: sample(dist, 1.0) })
      }
    }
    return rows
  })
  for (const { slope, dist, beam, glance, off } of rows) {
    const shine = beam.map((q, i) => q.y - off[i].y)
    const cut = off[5],
      track = off[3]
    const key = slope + '-' + dist
    if (shine[4] < shine[2] + 2 || shine[2] < shine[0] + 0.1 || beam[4].y < glance[4].y + 1)
      problems.push([key, 'reflection', shine])
    if (cut.b - cut.r < track.b - track.r + 0.36 || shine[5] > 0.2) problems.push([key, 'shade', cut, track])
    if (beam.some((q) => q.clip > 0.01) || off.some((q) => q.y < 1)) problems.push([key, 'clipped', beam])
    checked.push(key)
  }
  await writeFile('shine.json', JSON.stringify(rows, null, 2))
  return { checked, problems }
}
