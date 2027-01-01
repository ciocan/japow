// Two pages on the local dev server, with live/ running on this machine. Never join a public resort.
async (page) => {
  const port = globalThis.JAPOW_PORT ?? 4173
  const live = globalThis.JAPOW_LIVE_PORT ?? 9410
  // A production build ignores the local socket address.
  const client = await fetch(`http://localhost:${port}/@vite/client`)
  if (!client.ok || !client.headers.get('content-type')?.includes('javascript'))
    throw new Error('Use bun dev for this test.')
  const problems = [], checked = []
  const watch = async (p) => {
    // Each rider has a separate browser profile. Keep both on the local server.
    await p.addInitScript(() => localStorage.setItem('japow-stats', 'off'))
    p.on('request', (r) => {
      if (/^https?:/.test(r.url()) && new URL(r.url()).origin !== `http://localhost:${port}`)
        problems.push('external request during a local ride')
    })
    p.on('pageerror', (e) => problems.push(e.message))
    p.on('console', (m) => {
      if (m.type() === 'error') problems.push(m.text())
    })
  }
  const screen = (p, name) => p.waitForSelector('#app[data-screen="' + name + '"]', { timeout: 40000 })
  const open = async (p, name) => {
    await p.setViewportSize({ width: 844, height: 390 })
    await p.goto(`http://localhost:${port}/${name}?live=ws://127.0.0.1:${live}`)
    await screen(p, 'above')
  }
  const join = async (p) => {
    await p.click('#drop')
    await screen(p, 'riding')
    await p.waitForFunction(
      () => [...window.japow.together.others.all.values()].some((r) => r.here && Math.hypot(...r.v) > 0.1),
      null, { timeout: 15000 },
    )
  }
  const check = (p) => p.evaluate(() => {
    const { game, renderer, together } = window.japow
    const riders = [...together.others.all.values()]
    const models = renderer.crowd.drawn
    if (riders.length !== 1 || !riders[0].here) return 'missing rider'
    if (renderer.gl.getError() || renderer.gl.isContextLost()) return 'WebGL error'
    if (!game.uni.every(Number.isFinite) || !riders[0].parts.every(Number.isFinite)
      || !models.every((d) => d.bones.every(Number.isFinite))) return 'bad pose'
    return models.some((d) => d.seen) ? 'visible' : 'outside'
  })
  await watch(page)
  for (const name of ['rusutsu', 'hirafu']) {
    const other = await page.context().browser().newPage()
    try {
      await watch(other)
      await open(page, name)
      await open(other, name)
      await Promise.all([join(page), join(other)])
      await page.keyboard.down('ArrowLeft')
      await page.waitForTimeout(360)
      await page.keyboard.up('ArrowLeft')
      await other.keyboard.press('ArrowUp')
      await other.waitForTimeout(850)
      const views = await Promise.all([check(page), check(other)])
      for (const view of views) if (!['visible', 'outside'].includes(view)) problems.push(name + ' ' + view)
      if (!views.includes('visible')) problems.push('no visible rider at ' + name)
      await (views[0] === 'visible' ? page : other).screenshot({ path: 'tools/shots/local-pair-' + name + '.png' })
      checked.push(name + ' joined')
    } finally {
      await other.close()
    }
    await page.waitForFunction(() => !window.japow.together.others.all.size, null, { timeout: 12000 })
    checked.push(name + ' left')
  }
  return { problems, checked }
}
