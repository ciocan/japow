// The camera of the view from above: it has to look where it says, or the labels and the marker land in the wrong place.

import { describe, expect, test } from 'bun:test'
import { aim, fit, hit, project, type Orbit } from '../src/engine/overview'
import { heightAt } from '../src/engine/resort'
import { made, resort } from './hill'

const orbit: Orbit = { x: 120, y: 300, z: -80, far: 900, yaw: -1.2, pitch: 0.8 }

describe('the view from above', () => {
  test('has what it looks at in the middle of the picture', () => {
    for (const aspect of [0.46, 1.8]) {
      const p = project(aim(orbit, aspect).view, orbit.x, orbit.y, orbit.z)
      expect(p.x).toBeCloseTo(0, 5)
      expect(p.y).toBeCloseTo(0, 5)
      expect(p.w).toBeCloseTo(orbit.far, 3)
    }
  })

  test('has the right things on the right and higher ground further up', () => {
    // Looking north from the south, east is on the right.
    const { view } = aim({ ...orbit, yaw: 0 }, 1.5)
    expect(project(view, orbit.x + 50, orbit.y, orbit.z).x).toBeGreaterThan(0)
    expect(project(view, orbit.x, orbit.y + 50, orbit.z).y).toBeGreaterThan(0)
    expect(project(view, orbit.x, orbit.y, orbit.z - 50).y).toBeGreaterThan(0)
    // Looking east, south is on the right.
    const east = aim({ ...orbit, yaw: Math.PI / 2 }, 1.5).view
    expect(project(east, orbit.x, orbit.y, orbit.z + 50).x).toBeGreaterThan(0)
  })

  test('puts the camera above what it looks at, as far away as asked', () => {
    const { eye } = aim(orbit, 1)
    expect(eye[1]).toBeGreaterThan(orbit.y)
    expect(Math.hypot(eye[0] - orbit.x, eye[1] - orbit.y, eye[2] - orbit.z)).toBeCloseTo(orbit.far, 3)
  })

  test('starts far enough away to see the whole mountain, on a phone and on a wide screen', () => {
    // A wide mountain, one that is deeper than it is wide, as Rusutsu is, and one seen from the east, as Hirafu is.
    for (const map of [
      { x0: -700, z0: -500, cols: 1001, rows: 751, step: 2 },
      { x0: -3640, z0: -5260, cols: 2471, rows: 3131, step: 2 },
      { x0: -2240, z0: -1550, cols: 2151, rows: 1411, step: 2, facing: -Math.PI / 2 },
    ]) {
      const x1 = map.x0 + (map.cols - 1) * map.step,
        z1 = map.z0 + (map.rows - 1) * map.step
      for (const aspect of [0.42, 0.46, 0.75, 1.6, 2.2]) {
        const { view } = aim(fit(map, aspect, 200), aspect)
        for (const x of [map.x0, x1])
          for (const z of [map.z0, z1]) {
            const p = project(view, x, 200, z)
            expect(p.w).toBeGreaterThan(0)
            expect(Math.abs(p.x)).toBeLessThan(1)
            expect(p.y).toBeLessThan(0.9)
            // The button lies below this.
            expect(p.y).toBeGreaterThan(-0.75)
          }
      }
    }
  })
})

test.skipIf(!made)('a click lands on the snow that it points at', () => {
  const o: Orbit = { x: -1000, y: 200, z: -1500, far: 2000, yaw: 2.6, pitch: 0.8 }
  for (const aspect of [0.46, 1.8]) {
    const camera = aim(o, aspect)
    for (const [x, y] of [
      [0, 0],
      [-0.6, 0.3],
      [0.7, -0.7],
      [0.2, 0.6],
    ]) {
      const p = hit(resort, camera, aspect, x, y)!,
        back = project(camera.view, p.x, heightAt(resort, p.x, p.z), p.z)
      expect(back.x).toBeCloseTo(x, 2)
      expect(back.y).toBeCloseTo(y, 2)
    }
    // Over the horizon there is nothing to land on.
    expect(hit(resort, aim({ ...o, pitch: 0.2 }, aspect), aspect, 0, 0.98)).toBeNull()
  }
})
