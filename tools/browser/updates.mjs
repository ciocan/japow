// Read the notes without loading a ride, then open a season and return to the title by keyboard.
async (page) => {
  const checked = [], problems = []
  const expect = (ok, why) => { if (!ok) problems.push(why) }
  const press = (key) => page.keyboard.press(key)
  const wait = (selector) => page.waitForSelector(selector, { timeout: 15000 })
  const title = () => wait('#app[data-screen=title] #go')
  const root = 'http://localhost:4173'
  await page.addInitScript(() => {
    localStorage.setItem('japow-stats', 'off')
    localStorage.setItem('japow-records', JSON.stringify({ best: 78213, runs: 16 }))
  })
  let reads = 0, downloads = 0, offline = true
  page.on('pageerror', (e) => problems.push(e.name))
  page.on('websocket', (socket) => {
    if (new URL(socket.url()).pathname === '/ws/fox') problems.push('Opened a group before Create group')
  })
  page.on('response', (r) => {
    if (r.headers()['content-type']?.includes('application/wasm')) downloads++
  })
  await page.route(root + '/_serverFn/**', (route) => {
    if (route.request().method() === 'GET') {
      reads++
      if (offline) return route.abort()
    }
    return route.fallback()
  })
  await page.goto(root + '/updates')
  await wait('#updates')
  await page.evaluate(() => document.fonts.ready)
  await page.waitForFunction(() => [...document.querySelectorAll('#updates article img')].every(e => e.naturalWidth > 0))
  const head = await page.evaluate(() => ({
    canonical: [...document.querySelectorAll('link[rel=canonical]')].map(e => e.href),
    viewport: [...document.querySelectorAll('meta[name=viewport]')].map(e=>e.content),
    text: document.querySelectorAll('meta[name=description]').length,
    days: [...document.querySelectorAll('#updates time')].map(e=>e.dateTime),
    picture: document.querySelector('#season-2 img')?.naturalWidth,
    friends: document.querySelector('#ride-with-friends img')?.naturalWidth,
    invite: document.querySelector('#ride-with-friends #friends-link[aria-keyshortcuts="W"]')?.getAttribute('href'),
    fox: document.querySelector('#fox-runs img')?.naturalWidth,
    foxStarts: document.querySelectorAll('#fox-runs #fox-go, #fox-runs #fox-today').length,
    standings: document.querySelector('#season-scores')?.closest('article')?.id,
    ids: [...document.querySelectorAll('#updates [id]')].map(e => e.id),
  }))
  expect((await page.title()) === 'Japow updates' && head.text === 1, 'title and description')
  expect(head.canonical.join() === 'https://japow.run/updates', 'canonical')
  expect(head.viewport.length === 1 && !head.viewport[0].includes('user-scalable'), 'zoom')
  expect(head.days.length >= 5 && head.days.join() === [...head.days].sort().reverse().join(), 'publication order')
  expect(head.picture > 0 && head.ids.length === new Set(head.ids).size, 'picture and anchors')
  expect(head.friends > 0 && head.invite === '/friends', 'missing friends picture or invitation link')
  expect(head.fox > 0 && head.foxStarts === 2, 'missing fox picture or starts')
  expect(head.standings === 'season-2', 'the season still holds the archive')
  expect(reads === 0 && downloads === 0, 'loading the notes asked for scores or a ride')
  // Reveal the keyboard shortcuts even on a touch screen.
  await press('Tab')
  for (const [width, height] of [[320,568],[390,844],[568,320],[844,390],[1440,900]]) {
    await page.setViewportSize({width,height})
    await page.evaluate(()=>scrollTo(0,0))
    const fits = await page.evaluate(() => {
      const links = [...document.querySelectorAll('#updates nav a, #friends-link, #season-scores, #play')].map(e=>e.getBoundingClientRect())
      const photo = document.querySelector('#ride-with-friends img')?.getBoundingClientRect()
      const heading = document.getElementById('ride-with-friends-heading')?.getBoundingClientRect()
      if (!photo || !heading || heading.left < photo.left + photo.width * .48 ||
          heading.right > photo.right || heading.bottom > photo.bottom) return false
      const article = document.getElementById('fox-runs')
      if (!article) return false
      const starts = [...article.querySelectorAll('#fox-buttons a')]
      if (starts.some(button => {
        if (getComputedStyle(button, '::after').display === 'none') return true
        const label = document.createRange()
        label.selectNodeContents(button.lastChild)
        const box = button.getBoundingClientRect()
        const text = label.getBoundingClientRect()
        return text.left < box.left + 5 || text.right > box.right - 5 || button.scrollWidth > button.clientWidth
      })) return false
      const next = article.nextElementSibling.getBoundingClientRect()
      const a = article.querySelector('#fox-go').getBoundingClientRect()
      const b = article.querySelector('#fox-today').getBoundingClientRect()
      return next.top - article.getBoundingClientRect().bottom >= 24 &&
        (a.right <= b.left || a.bottom <= b.top) &&
        document.documentElement.scrollWidth <= innerWidth &&
        links.every(b=> b.left >= 0 && b.right <= innerWidth && b.height >= 44) &&
        links[0].right <= links[1].left
    })
    expect(fits, 'links at ' + width)
    await page.screenshot({path:'tools/shots/updates-'+width+'.png',fullPage:true})
    checked.push(width)
  }
  await press('t')
  await wait('#retry-scores')
  expect(reads === 1, 'only open the archive on request')
  if (!(await page.locator('[aria-label="Past season"]').count()))
    expect((await page.innerText('#past-best')).includes('78,213'), 'local best offline')
  offline = false
  await page.click('#retry-scores')
  await page.waitForFunction(()=>document.querySelector('#past-scores') && !document.querySelector('#past-scores').textContent.includes('Fetching'))
  expect(!(await page.locator('#retry-scores').count()), 'retry archive')
  expect(reads === 2 && downloads === 0, 'archive retry should not load the ride')
  await press('t')
  await page.waitForSelector('#past-scores',{state:'hidden'})
  await press('a')
  await wait('#about')
  expect(new URL(page.url()).hash === '#ride', 'controls link')
  await press('u')
  await wait('#updates')
  expect(!downloads, 'reading About or Updates loaded the ride')
  await press('Escape')
  await title()
  expect(downloads === 1, 'the trip to the game downloaded the ride '+downloads+' times')
  await press('u')
  await wait('#updates')
  await press('Enter')
  await title()
  expect(downloads === 1, 'returning from Updates downloaded the game again')
  expect((await page.locator('#best').count())===0,'past best on title')
  await press('u')
  await wait('#updates')
  await press('w')
  await wait('#group-create')
  expect(page.url() === root + '/friends', 'W should open a new group without an invitation')
  await page.setViewportSize({width:390,height:844})
  await page.goto(root + '/updates#ride-with-friends')
  await wait('#ride-with-friends')
  await page.tap('#friends-link')
  await wait('#group-create')
  expect(page.url() === root + '/friends', 'the friends link on a phone')
  // A press near the top must still hit the button when the finger lifts.
  await page.goto(root + '/updates')
  await page.evaluate(() => document.fonts.ready)
  const link = await page.locator('#friends-link').boundingBox()
  await page.mouse.click(link.x + link.width / 2, link.y + 1)
  await wait('#group-create')
  expect(page.url() === root + '/friends', 'press near the top of the friends button')
  return {checked, problems}
}
