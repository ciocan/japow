// The camera of the view from above: it has to look where it says, or the labels and the marker land in the wrong place.

import { describe, expect, test } from 'bun:test'
import { aim, fit, project, type Orbit } from '../src/engine/overview'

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
    const map = { x0: -700, z0: -500, cols: 1001, rows: 751, step: 2 }
    for (const aspect of [0.46, 0.75, 1.6, 2.2]) {
      const o = fit(map, aspect, 200),
        { view } = aim(o, aspect)
      for (const x of [-700, 1300])
        for (const z of [-500, 1000]) {
          const p = project(view, x, 200, z)
          expect(Math.abs(p.x)).toBeLessThan(1)
          expect(Math.abs(p.y)).toBeLessThan(1)
        }
    }
  })
})
