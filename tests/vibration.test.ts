// Keep the driver separate from the ride. Slow motion must still run
// when the phone cannot buzz or the rider turns vibration off.
import { expect, test } from 'bun:test'
import { Vibration } from '../src/engine/vibration'

test('off until asked, cancel on pause and on turning it off', () => {
  const rows: (number | number[])[] = []
  const seen: (boolean | null)[] = []
  const v = new Vibration(
    (p) => {
      rows.push(p)
      return true
    },
    (on) => seen.push(on),
  )
  expect(v.enabled).toBe(false)
  v.play(-1)
  expect(rows).toEqual([])
  v.toggle()
  v.play(-1)
  v.stop()
  v.stop()
  v.play(-2)
  v.toggle()
  v.play(9)
  expect(seen).toEqual([false, true, false])
  expect(rows).toEqual([[40, 30, 70], 0, [20, 60, 20, 60, 60], 0])
})
test('unavailable, refused or lost vibration never interrupts the ride', () => {
  for (const send of [
    undefined,
    () => false,
    () => {
      throw new Error('device lost')
    },
  ]) {
    const v = new Vibration(send, () => {})
    v.toggle()
    v.play(30)
    v.stop()
    expect(v.enabled).toBeNull()
  }
})
