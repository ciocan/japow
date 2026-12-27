import { expect, test } from 'bun:test'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { PLACES, RUSUTSU } from '../src/resorts'
import { made, resort } from './hill'

test('the sitemap lists every page', () => {
  const pages = readdirSync('src/routes')
    .filter((file) => !file.startsWith('__'))
    .map((file) => `https://japow.run/${file.replace(/\.tsx$/, '').replace(/^index$/, '')}`)
  const listed = [...readFileSync('public/sitemap.xml', 'utf8').matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1])
  expect(listed.sort()).toEqual(pages.sort())
  expect(readFileSync('public/robots.txt', 'utf8')).toContain('Sitemap: https://japow.run/sitemap.xml')
})

test('the picture for links is what its tags say', () => {
  const jpeg = readFileSync('src/assets/card.jpg')
  // WhatsApp leaves out pictures that are much bigger than this.
  expect(jpeg.length).toBeLessThan(300_000)
  // Walk the parts of the file to the one with the size in it, SOF0 or SOF2.
  let at = 2
  while (jpeg[at + 1] !== 0xc0 && jpeg[at + 1] !== 0xc2) at += 2 + jpeg.readUInt16BE(at + 2)
  expect([jpeg.readUInt16BE(at + 7), jpeg.readUInt16BE(at + 5)]).toEqual([1200, 630])
})

test('the icons for a home screen are as big as they say', () => {
  const { icons, start_url } = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8')) as {
    icons: { src: string; sizes: string }[]
    start_url: string
  }
  expect(start_url).toBe('/')
  for (const { src, sizes } of [...icons, { src: '/icon-180.png', sizes: '180x180' }]) {
    const png = readFileSync(`public${src}`)
    expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(sizes)
  }
})

test('every resort that says it is ready has a page', () => {
  const ready = PLACES.filter((p) => p.to)
  expect(ready.length).toBeGreaterThan(0)
  for (const { to } of ready) expect(existsSync(`src/routes${to}.tsx`)).toBe(true)
})

test.skipIf(!made)('what the page says about Rusutsu is true of its map', () => {
  const facts = Object.fromEntries(RUSUTSU.facts)
  // The way back on a lift that runs both ways has a name of its own, and is still the same lift.
  expect(facts.Lifts).toBe(String(resort.lifts.filter((l) => l.way !== 'back').length))
  expect(facts.Runs).toBe(String(resort.names.filter((n) => !n.lift).length))
})
