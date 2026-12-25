import { expect, test } from 'bun:test'
import { nameButter, nameSlide, nameTrick } from '../src/engine/hud'

test('tricks are named from half turns and packed flips', () => {
  expect(nameTrick(0, 0)).toBe('Big air')
  expect(nameTrick(2, 0)).toBe('Backside 360')
  expect(nameTrick(-1, 0)).toBe('Frontside 180')
  expect(nameTrick(0, 10)).toBe('Backflip')
  expect(nameTrick(0, -10)).toBe('Front flip')
  expect(nameTrick(2, 21)).toBe('Double backflip 360 indy')
  expect(nameTrick(0, 1)).toBe('Indy grab')
})

test('slides and butters are named', () => {
  expect(nameSlide(11)).toBe('Boardslide')
  expect(nameSlide(20)).toBe('Box 50-50')
  expect(nameButter(0)).toBe('Tail press')
  expect(nameButter(-2)).toBe('Butter 360')
})
