// Capture the whole ride twice with the same input or the same camera.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { digest, room } from './players.mjs'

export function tape(record, name) {
  const line = record.lines.find((x) => x.name === name)
  assert(line, 'No recording for ' + name)
  const bytes = Buffer.from(line.controls, 'base64')
  assert.equal(bytes.length % 4, 0)
  const moves = []
  for (let i = 0; i < bytes.length; i += 4)
    moves.push([bytes.readInt8(i + 2) / 127, bytes[i + 3] & 3, bytes[i + 3] >> 2, bytes.readUInt16LE(i) / 10000])
  return { mode: line.mode, seed: line.seed, hz: record.hz, marks: line.marks, moves }
}

export async function film(browser, build, folder, line, first, last, width, height, reference = null) {
  const shared = reference && { warm: reference.meta.warm, shots: reference.rows.map(lens) }
  assert(first >= 0 && first < last && last < line.moves.length)
  assert(!shared || shared.shots.length === last - first + 1)
  assert([60, 120].includes(line.hz))
  assert(
    line.moves.every((x) => x.length === 3 || Math.abs(x[3] - 1 / line.hz) < 0.0001),
    'Expected a steady clock',
  )
  await mkdir(folder, { recursive: true })
  const { context, page, errors } = await room(browser, build, width, height)
  const out = join(folder, 'play.mp4')
  const rows = []
  try {
    const meta = await page.evaluate(play, { line, shared, first, last })
    assert(meta.level === 0 && meta.width === width && meta.height === height)
    const encode = spawn(
      'ffmpeg',
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-n',
        '-f',
        'image2pipe',
        '-framerate',
        String(line.hz),
        '-i',
        'pipe:0',
        '-an',
        '-vcodec',
        'libx264',
        '-preset',
        'veryfast',
        '-threads',
        '4',
        '-pix_fmt',
        'yuv420p',
        '-crf',
        '13',
        '-vf',
        'scale=out_color_matrix=bt709',
        '-colorspace',
        'bt709',
        '-movflags',
        '+faststart',
        out,
      ],
      { stdio: ['pipe', 'ignore', 'inherit'] },
    )
    let failed
    encode.stdin.on('error', (e) => {
      failed = e
    })
    const done = once(encode, 'close').catch((e) => {
      failed = e
      return [-1]
    })
    try {
      for (let i = first; i <= last; i++) {
        const { png, row } = await page.evaluate(() => window.take())
        const frame = Buffer.from(png, 'base64')
        assert(frame.length > 10000, 'Empty picture')
        assert.equal(i, row.i)
        assert(Object.values(row.world).flat().every(Number.isFinite))
        row.hash = digest(frame)
        assert.notEqual(row.hash, rows.at(-1)?.hash, 'Repeated picture')
        rows.push(row)
        if (failed) throw failed
        if (!encode.stdin.write(frame)) await once(encode.stdin, 'drain')
        if (
          i === first ||
          i === last ||
          (i - first) % Math.ceil(line.hz / 6) === 0 ||
          Object.values(line.marks).includes(i)
        ) {
          await writeFile(join(folder, String(i) + '.png'), frame)
        }
      }
    } finally {
      encode.stdin.end()
      const [status] = await done
      if (failed) throw failed
      assert.equal(status, 0, 'Encoding failed')
    }
    assert.deepEqual(errors, [])
    const report = {
      build: build.record,
      meta,
      first,
      last,
      hz: line.hz,
      mode: line.mode,
      seed: line.seed,
      locked: !!shared,
      movie: digest(await readFile(out)),
      input: digest(JSON.stringify(line.moves)),
      rows,
    }
    await writeFile(join(folder, 'trace.json'), JSON.stringify(report) + '\n')
    return report
  } finally {
    await context.close()
  }
}

const lens = ({ eye, basis, view, org }) => ({ eye, basis, view, org })

// The same WebGL2 renderer as the page, without HUD, audio or network.
// Advance every recorded step. Warm the shadows, snow and camera before
// the first saved frame. Measurements never go into the video.
export async function play({ line, shared, first, last }) {
  const { load, U, M, D, Renderer, RIDER_FLOATS, TRAIL_N, layout, trailResolution, snowAt } = await import('/player.js')
  const g = await load(fetch('/japow.wasm'))
  const canvas = document.querySelector('canvas')
  const r = new Renderer(canvas, g)
  r.level = 0
  r.resize()
  const { width, height } = canvas,
    { gl } = r
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const hardware = info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL)
  if (!hardware || /software|swiftshader|llvmpipe|virtualbox|basic render/i.test(hardware))
    throw Error('A hardware WebGL2 context is required')
  const { moves, mode, seed, hz } = line
  const strip = (n) => {
    const k = g.build(n)
    if (k >= 0) r.strip(k, g.stage)
    return k
  }
  g.start(seed, mode)
  r.equip?.(mode)
  for (let guard = 0; strip(64) !== -2; guard++) if (guard > 5000) throw Error('Incomplete mountain')

  // Interpolate the actual three transforms and the patch beneath each
  // board vertex. Keep the intact snow and the track as separate heights.
  if (U.patch !== layout.patch || TRAIL_N !== trailResolution || RIDER_FLOATS !== 15)
    throw Error('Different board or patch layout')
  const stock = g.body(0)
  const vertices = stock.v.slice()
  if (r.fitted && g.fit) {
    const changed = g.fit(vertices, line.mode)
    vertices.set(changed, vertices.length - changed.length)
  }
  const board = []
  for (let i = 0; i < stock.verts; i += 1) {
    const j = i * RIDER_FLOATS
    const a = vertices[j + 13],
      b = vertices[j + 14]
    const bones = Array.from(vertices.subarray(j + 10, j + 13))
    const weights = [a, b, 1 - a - b]
    const primary = bones[weights.indexOf(Math.max(...weights))]
    if (primary < 16 || primary > 18) continue
    board.push(j)
  }
  if (board.length < 32) throw Error('Missing board')
  function clearance() {
    const v = vertices,
      u = g.uni
    let top = Infinity,
      trail = Infinity,
      nose = Infinity,
      tail = Infinity
    for (const i of board) {
      let x = 0,
        y = 0,
        z = 0
      for (let j = 0; j < 3; j++) {
        const w = j < 2 ? v[i + 13 + j] : 1 - v[i + 13] - v[i + 14]
        if (w <= 0) continue
        const n = U.rider + 12 * v[i + 10 + j]
        x += w * (u[n] * v[i] + u[n + 1] * v[i + 1] + u[n + 2] * v[i + 2] + u[n + 3])
        y += w * (u[n + 4] * v[i] + u[n + 5] * v[i + 1] + u[n + 6] * v[i + 2] + u[n + 7])
        z += w * (u[n + 8] * v[i] + u[n + 9] * v[i + 1] + u[n + 10] * v[i + 2] + u[n + 11])
      }
      const d = y - snowAt(g, x, z, true)
      top = Math.min(top, y - snowAt(g, x, z, false))
      trail = Math.min(trail, d)
      if (v[i] > 0) nose = Math.min(nose, d)
      else tail = Math.min(tail, d)
    }
    if (![top, trail, nose, tail].every(Number.isFinite)) throw Error('Missing contact')
    return { top, trail, nose, tail }
  }

  const step = (i) => {
    const [steer, hold, flags, dt = 1 / hz] = moves[i]
    strip(3)
    strip(3)
    g.frame(dt, steer, hold, flags, r.aspect, 330, 1)
    return dt
  }
  const triplet = (n, f = g.uni) => [f[n], f[n + 1], f[n + 2]]
  const plus = (p, q) => p.map((x, k) => x + q[k])
  const minus = (p, q) => p.map((x, k) => x - q[k])
  const local = (bone, x, y, z) =>
    [0, 4, 8].map((row) => {
      const u = g.uni,
        b = U.rider + 12 * bone + row
      return u[b] * x + u[b + 1] * y + u[b + 2] * z + u[b + 3]
    })
  const pixel = (p) => {
    const u = g.uni
    const a = (k) => p.reduce((v, t, j) => v + t * u[U.view + 4 * j + k], u[U.view + 12 + k])
    const z = a(3)
    if (z <= 0) throw Error('Body behind camera')
    return [((1 + a(0) / z) * width) / 2, ((1 - a(1) / z) * height) / 2, z]
  }
  function body() {
    const out = {
      board: local(16, 0, 0, 0),
      nose: local(17, 0.78, 0.05, 0),
      tail: local(18, -0.78, 0.05, 0),
      hips: local(0, 0, 0.893, 0),
      chest: local(1, 0, 1.105, 0),
      head: local(2, 0, 1.55, -0.01),
    }
    for (const s of [-1, 1]) {
      const k = 1 - s,
        foot = s === 1 ? 'Front' : 'Rear'
      out['knee' + foot] = local(8 + k, 0.2419 * s, 0.4842, 0.1571)
      out['boot' + foot] = local(s === 1 ? 11 : 12, 0.26 * s, 0, 0)
      out['elbow' + foot] = local(4 + k, 0.401 * s, 1.131, 0.015)
      out['hip' + foot] = local(7 + k, 0.09 * s, 0.843, 0)
      out['ankle' + foot] = local(8 + k, 0.26 * s, 0.133, -0.02)
      out['shoulder' + foot] = local(3 + k, 0.185 * s, 1.338, 0)
      out['wrist' + foot] = local(4 + k, 0.532 * s, 0.974, 0.178)
      out['hand' + foot] = local(s === 1 ? 14 : 15, 0.532 * s, 0.974, 0.178)
    }
    return out
  }
  function camera() {
    const u = g.uni,
      org = triplet(U.org)
    return {
      eye: plus(triplet(U.eye), org),
      org,
      basis: Array.from(u.subarray(U.basis, U.basis + 12)),
      view: Array.from(u.subarray(U.view, U.view + 16)),
    }
  }
  // Count lost highlights in the original framebuffer, before the
  // round trip through a video codec. Keep all readbacks in this tool.
  const pixels = new Uint8Array(4 * width * height)
  function exposure() {
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
    let paper = 0,
      black = 0,
      hot = 0,
      sum = 0,
      total = 0
    for (let i = 0; i < pixels.length; i += 4) {
      const r = pixels[i],
        g = pixels[i + 1],
        b = pixels[i + 2]
      if (r === 255 && g === 255 && b === 255) paper++
      if (r >= 250 && g >= 250 && b >= 250) hot++
      if (r <= 4 && g <= 4 && b <= 4) black++
      sum += 54 * r + 183 * g + 19 * b
      total++
    }
    return { paper: paper / total, hot: hot / total, black: black / total, mean: sum / (256 * total) }
  }
  // Compare this sample and a redraw without the rider. Keep the same
  // shadow map, translucent snow and camera. Never draw twice in play.
  const background = new Uint8Array(pixels.length)
  function outline() {
    const draw = r.drawRider
    try {
      r.drawRider = (name, game) => {
        if (name !== 'rider') return draw.call(r, name, game)
      }
      r.draw(g, 0)
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, background)
    } finally {
      r.drawRider = draw
    }
    let x0 = width,
      y0 = height,
      x1 = 0,
      y1 = 0,
      count = 0,
      contrast = 0
    for (let i = 0; i < background.length; i += 4) {
      const dr = pixels[i] - background[i]
      const dg = pixels[i + 1] - background[i + 1]
      const db = pixels[i + 2] - background[i + 2]
      if (Math.abs(dr) + Math.abs(dg) + Math.abs(db) <= 12) continue
      const x = (i / 4) % width,
        y = height - 1 - Math.floor(i / (4 * width))
      count++
      contrast += Math.abs(54 * dr + 183 * dg + 19 * db) / 256
      x0 = Math.min(x, x0)
      x1 = Math.max(x, x1)
      y0 = Math.min(y, y0)
      y1 = Math.max(y, y1)
    }
    if (!count || gl.isContextLost() || gl.getError()) throw Error('Lost rider mask')
    return { x0, y0, x1, y1, count, contrast: contrast / count }
  }
  function read(i) {
    // motion() can grow Wasm memory. Read the other views after it.
    const m = g.motion?.()
    const u = g.uni,
      org = triplet(U.org)
    const points = body(),
      world = {},
      picture = {}
    for (const [name, p] of Object.entries(points)) {
      world[name] = plus(p, org)
      picture[name] = pixel(p)
    }
    const a = picture.nose,
      b = picture.tail
    const boardLength = Math.hypot(a[0] - b[0], a[1] - b[1])
    const {
      x,
      y,
      z,
      metres,
      speed,
      air,
      lean,
      tumble,
      wear,
      groom,
      loose,
      sink,
      dir,
      grind,
      skid,
      clock,
      laid,
      zone,
      spin,
      flip,
    } = g.hud
    const frame = {
      i,
      clock,
      light: exposure(),
      gap: clearance(),
      laid,
      zone,
      spin,
      flip,
      metres,
      x,
      y,
      z,
      speed,
      air,
      lean,
      tumble,
      wear,
      groom,
      loose,
      sink,
      dir,
      grind,
      skid,
      world,
      picture,
      boardLength,
      sky: Array.from(u.subarray(U.sky, U.sky + 16)),
      ...camera(),
      events: g.events,
      draws: r.calls,
      triangles: r.tris,
      puffs: g.draws[D.puffs],
    }
    if (m) {
      frame.motion = Object.fromEntries(Object.entries(M).map(([name, j]) => [name, m[j]]))
      if (!m.every(Number.isFinite)) throw Error('Invalid contact')
    }
    if (
      !(frame.light.mean > 4 && frame.light.mean < 251) ||
      !u.every(Number.isFinite) ||
      !(boardLength > 0) ||
      gl.isContextLost() ||
      gl.getError() !== 0
    )
      throw Error('Lost image at ' + i)
    return frame
  }
  // Forward, roll and field of view travel together. Rebase the view
  // if the renderer chose a different nearby origin on a long descent.
  function lock(ref) {
    const u = g.uni,
      d = minus(triplet(U.org), ref.org)
    u.set(ref.view, U.view)
    for (let k = 0; k < 4; k++) u[U.view + 12 + k] += d.reduce((v, t, j) => v + t * ref.view[4 * j + k], 0)
    u.set(minus(ref.eye, triplet(U.org)), U.eye)
    u.set(ref.basis, U.basis)
  }
  const from = Math.max(0, first - hz),
    warm = []
  for (let i = 0; i < first; i++) {
    const dt = step(i)
    if (i >= from) {
      if (shared) lock(shared.warm[i - from])
      r.draw(g, dt)
      warm.push(camera())
    }
  }
  let at = first
  window.take = async () => {
    if (at > last) throw Error('Outside recording')
    const i = at++,
      dt = step(i)
    if (shared) lock(shared.shots[i - first])
    r.draw(g, dt)
    const row = read(i)
    const png = canvas.toDataURL('image/png').split(',')[1]
    row.outline = outline()
    return { row, png }
  }
  return { width, height, hardware, level: r.level, warm }
}
