// Playwright smoke test for a local production preview. Keep the public live server out of it.
async (page) => {
  const port = Number(globalThis.JAPOW_PORT ?? 4173)
  const origin = 'http://127.0.0.1:' + port
  const checked = [], problems = [], wasm = new Set()
  let resort = false
  await page.routeWebSocket(/.*/, (socket) => socket.close())
  await page.route('**/*', (route) =>
    [origin, 'https://challenges.cloudflare.com'].includes(new URL(route.request().url()).origin) ? route.continue() : route.abort())
  page.on('pageerror', (error) => problems.push(error.name))
  page.on('response', (res) => {
    const path = new URL(res.url()).pathname
    if (path === '/@vite/client') problems.push('Use the production preview')
    if (res.status() >= 400) problems.push('HTTP ' + res.status() + ' for ' + res.request().resourceType())
    if (path.endsWith('.wasm')) wasm.add(path)
    if (/\/resort(?:-[\w-]+)?\.wasm$/.test(path)) resort = true
  })
  const screen = (name) => page.waitForSelector('#app[data-screen="' + name + '"]', { timeout: 40000 })
  const frame = async (label) => {
    const ready = await page.evaluate(() => {
      const { game, renderer } = window.japow
      const { gl, calls, tris } = renderer
      return calls > 0 && tris > 0 && game.uni.every(Number.isFinite) &&
        !gl.isContextLost() && gl.getError() === gl.NO_ERROR
    })
    if (!ready) problems.push(label + ' failed to draw')
    else checked.push(label)
    await page.screenshot({ animations: 'disabled', path: 'tools/shots/production-' + label + '.png' })
  }
  for (const path of ['', 'rusutsu', 'hirafu']) {
    const name = path || 'run'
    resort = false
    await page.setViewportSize(path === 'rusutsu' ? { width: 844, height: 390 } : { width: 390, height: 844 })
    await page.goto(origin + '/' + path)
    await screen(path ? 'above' : 'title')
    if (!path) {
      const titleFont = await page.evaluate(() => {
        const links = document.querySelectorAll('link[rel="preload"][as="font"][type="font/woff2"]')
        return links.length === 1 && [...document.fonts].some((face) =>
          face.family.includes('Mochiy Pop One') && face.status === 'loaded')
      })
      if (!titleFont) problems.push('Missing title font or preload')
    }
    await frame(name + '-start')
    await page.click(path ? '#drop' : '#go')
    await screen('riding')
    // Free riding on a resort has speed but no distance along a course.
    await page.waitForFunction((hill) => hill ? window.japow.game.hud.speed > 1 : window.japow.game.hud.metres > 4, !!path)
    await frame(name + '-ride')
    await page.keyboard.press('p')
    await screen('paused')
    await page.click('#resume')
    await screen('riding')
    await frame(name + '-resume')
    if (resort !== !!path) problems.push('Unexpected resort module on ' + name)
  }
  if (![...wasm].some((file) => /\/japow(?:-[\w-]+)?\.wasm$/.test(file)))
    problems.push('Missing ride module')
  return { problems, checked, modules: wasm.size }
}
