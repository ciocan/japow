import { expect, test } from 'bun:test'
import { layout } from '../tools/layout'

test('the page uses the current Blood buffer sizes and offsets', async () => {
  expect(await Bun.file(new URL('../src/engine/layout.gen.ts', import.meta.url)).text()).toBe(layout())
})
