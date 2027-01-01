// Leave timing decisions to repeated hardware checks. Confirm that each
// first use and its repeat really do draw on the same recorded step.
async (page) => {
  const { mkdir, writeFile } = await import('node:fs/promises')
  const rows = [], checked = [], problems = []
  page.on('pageerror', e => problems.push(e.message))
  await mkdir('tools/shots', { recursive: true })
  for (const [width, height] of [[390, 844], [844, 390], [1440, 900]]) {
    await page.setViewportSize({ width, height })
    for (const place of ['practice', 'rusutsu', 'hirafu']) {
      const key = place + '-' + width
      await page.goto('http://localhost:4173/tools/browser/phone/first.html?' + place)
      await page.waitForFunction(() => window.result, null, { timeout: 60000 })
      const data = await page.evaluate(() => window.result)
      if (data.error) throw Error(key + ' ' + data.error)
      const names = place === 'practice' ? ['start', 'spray', 'fall'] : ['start', 'glass']
      for (const name of names) {
        const a = data.first[name], b = data.repeat[name]
        if (!a || !b || a.frame !== b.frame || (name === 'start' ? a.frame !== 0 : a.frame <= 0))
          problems.push(key + ' missed ' + name)
        for (const row of [a, b]) {
          if (!row?.calls || !row.triangles) problems.push(key + ' empty ' + name)
          if (data.timed && !(row?.update >= 0 && row.submit >= 0 && row.gap > 0 && row.peak >= row.gap))
            problems.push(key + ' missing times for ' + name)
        }
      }
      if (data.timed && !(data.entry >= data.first.start.submit)) problems.push(key + ' missing first draw')
      await page.screenshot({path: 'tools/shots/first-' + key + '.png'})
      rows.push({place, width, height, ...data})
      checked.push(key)
    }
  }
  await writeFile('tools/shots/first.json', JSON.stringify(rows, null, 2))
  return { checked, problems }
}
