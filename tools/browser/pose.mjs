// Playwright snippet: contact sheets of the rider from several sides, for judging the body against film.
// Writes tools/shots/pose-*.png, one row per camera. It needs the dev server, `bunx vite dev --port 4173`, because
// a build does not serve tools/.
async (page) => {
  const notes = []
  page.on('pageerror', (e) => notes.push('pageerror ' + e.message))
  await page.setViewportSize({ width: 1600, height: 1000 })
  // The studio steps the game itself.
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1
  })
  await page.goto('http://localhost:4173/?edge=run')
  await page.waitForFunction(() => window.japow, null, { polling: 100, timeout: 15000 })
  const jump = { script: 'jump', chunk: 4, off: 27, at: 200 }
  const sheets = {
    carve: { script: 'carve', half: 0.95, at: 30, times: [0.6, 0.9, 1.1, 1.25, 1.7], cams: ['behind', 'ahead', 'left'] },
    powder: { script: 'carve', half: 1, at: 262, times: [0.6, 1, 1.2, 1.4, 1.8], cams: ['behind', 'ahead', 'chase'] },
    skid: { script: 'hold', at: 30, mode: 1, times: [0.9, 1.3, 1.6, 1.85, 2.3], cams: ['behind', 'left', 'chase'] },
    grab: { ...jump, grab: 1, times: [0.45, 0.6, 0.75, 0.95, 1.2], cams: ['left', 'right', 'ahead'] },
    flip: { ...jump, flags: 2, times: [0.45, 0.6, 0.75, 0.95, 1.2], cams: ['left', 'ahead', 'chase'] },
    rail: { script: 'slide', add: 0, when: 'grind', limit: 240, times: [0.1, 0.2, 0.3, 0.4, 0.5], cams: ['left', 'ahead', 'chase'] },
  }
  for (const [name, o] of Object.entries(sheets)) {
    const r = await page.evaluate(async (o) => (await import('/tools/browser/studio.js')).shoot(o), { w: 320, h: 330, zoom: 0.8, ...o })
    await page.screenshot({ path: `tools/shots/pose-${name}.png`, clip: { x: 0, y: 0, width: 1600, height: 990 } })
    notes.push(`${name}: ${r.shot} moments`)
  }
  return notes
}
