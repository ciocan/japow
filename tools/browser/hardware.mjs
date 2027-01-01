// Hold flat samples of the chair, the tower and the seat in
// the same light. Sweep the eye through the sun's reflection.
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
    const { HEAD, LIGHT, CEDAR, BODY_SHADOW } = await import('/src/engine/shaders.ts')
    const { default: sills } = await import('/src/engine/shaders/sills.glsl?raw')
    const { default: lift } = await import('/src/engine/shaders/carrier.frag.glsl?raw')
    const samples = `
       vec2 grid=gl_FragCoord.xy/64.0;
       float i=floor(grid.y);
       vQ=vec3(fract(grid)*0.46,0.12);
       vN=vec3(0,1,0);
       vP=eye.xyz-probe.xyz;
       vInside=0.0;vAisle=0.0;vSide=0.0;vOccupied=1.0;vNear=0.0;
       if (i<1.) vPaint=vec4(0.16,0.19,0.23,40.);
       else if (i<2.) vPaint=vec4(0.46,0.52,0.61,40.);
       else if (i<3.) vPaint=vec4(0.67,0.73,0.79,40.);
       else if (i<4.) vPaint=vec4(0.30,0.32,0.34,29.);
       else vPaint=vec4(0.032,0.047,0.068,41.);
   `
    const body = lift
      .replace(/^(flat )?in /gm, '')
      .replace('void main() {', 'uniform vec4 probe;\nvoid main() {\n' + samples)
      .replace('float s = 1.0;', 'float s = probe.w;')
      .replace('if(bound<0.98)', 'if(false)')
      .replace('finish(withFog(c,vP))', '(c*0.125)')
    if (!body.includes('float s = probe.w;') || !body.includes('(c*0.125)') || !body.includes('if(false)'))
      throw Error('missing test light')
    const { light } = swatches(HEAD + LIGHT + BODY_SHADOW + sills + CEDAR + body, 64, 1, 5)
    for (const slope of [0.49, 0.74, 0.87]) {
      const sample = light(slope)
      for (const dist of [2.4, 12, 24]) {
        rows.push({
          slope,
          dist,
          beam: sample(dist, 0),
          glance: sample(dist, 0.58),
          side: sample(dist, 1.48),
          shade: sample(dist, 0, 0),
        })
      }
    }
    return rows
  })
  for (const { slope, dist, beam, glance, side, shade } of rows) {
    const shine = beam.map((q, i) => q.y - side[i].y)
    const shoulder = glance.map((q, i) => (q.y - side[i].y) / Math.max(1, shine[i]))
    const key = slope + '-' + dist
    if (shine[1] < shine[0] + 12 || shine[1] < shine[3] + 3 || shine[0] < shine[4] + 1)
      problems.push([key, 'return', shine])
    if (shoulder[0] < shoulder[1] + 0.035 || shoulder[3] < shoulder[2] + 0.025) problems.push([key, 'width', shoulder])
    if (beam.some((q) => q.clip) || shade.some((q) => q.y < 0.2) || shade[1].y < shade[4].y + 1)
      problems.push([key, 'shadow', beam, shade])
    checked.push(key)
  }
  await writeFile('hardware.json', JSON.stringify(rows, null, 2))
  return { checked, problems }
}
