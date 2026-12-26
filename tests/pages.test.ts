import { expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'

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
