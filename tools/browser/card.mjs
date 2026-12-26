// Playwright snippet: takes the picture that chats and social sites show next to a link, src/assets/card.jpg. It needs
// the dev server, `bunx vite dev --port 4173`. Run it again when the rider, the mountain or the logo has changed.
// The logo is at the top left because X writes the title of the page over the bottom left.
async (page) => {
  const notes = []
  page.on('pageerror', (e) => notes.push('pageerror ' + e.message))
  const was = page.viewportSize()
  // Half as big again as the picture, so that shrinking it smooths the edges.
  await page.setViewportSize({ width: 1800, height: 945 })
  // The studio steps the game itself.
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1
  })
  await page.goto('http://localhost:4173/?edge=run')
  await page.waitForFunction(() => window.japow, null, { polling: 100, timeout: 15000 })
  const seen = await page.evaluate(async () => {
    const { shoot } = await import('/tools/browser/studio.js')
    const { drawLogo } = await import('/src/engine/logo.ts')
    // A carve in powder at 280 m, with the next gate, the flock and Mount Yotei ahead.
    const seen = await shoot({
      script: 'carve',
      half: 0.95,
      at: 260,
      times: [1.55],
      cams: [[-3.4, 1.2, 1.05, 0.5, -2.03, 0.88]],
      w: 1200,
      h: 630,
      plain: true,
    })
    await document.fonts.load('100px "Mochiy Pop One"')
    const logo = document.createElement('canvas')
    drawLogo(logo)
    const ink = document.getElementById('sheet').getContext('2d')
    ink.imageSmoothingQuality = 'high'
    ink.drawImage(logo, 12, 14, 536, 225)
    return seen
  })
  await page.screenshot({
    path: 'src/assets/card.jpg',
    type: 'jpeg',
    quality: 86,
    clip: { x: 0, y: 0, width: 1200, height: 630 },
  })
  notes.push(`${seen.shot} picture at ${seen.log[0]?.[1]} m`)
  if (was) await page.setViewportSize(was)
  return notes
}
