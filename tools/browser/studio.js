// A photo studio for the rider. Loaded into the running page by a Playwright snippet:
//
//   await page.addInitScript(() => { window.requestAnimationFrame = (f) => { window.__next = f; return 1 } })
//   await page.goto('http://localhost:4173/?edge=run')
//   await page.evaluate(async (o) => (await import('/tools/browser/studio.js')).shoot(o), { ... })
//
// `shoot` rides a script and draws the moments you ask for from several cameras on one sheet.

const unit = (a) => {
  const l = Math.hypot(...a)
  return a.map((v) => v / l)
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** Point the frame's camera from `eye` at `to`. Mirrors put_view in game/frame.blood. */
export function aim(game, U, eye, to, tall, aspect) {
  const u = game.uni,
    f = unit(to.map((v, i) => v - eye[i])),
    r = unit(cross(f, [0, 1, 0])),
    up = cross(r, f)
  const near = 0.12,
    far = 900,
    za = (far + near) / (far - near),
    zb = (-2 * far * near) / (far - near)
  const rows = [r.map((v) => v / (tall * aspect)), up.map((v) => v / tall), f.map((v) => v * za), f]
  rows.forEach((row, i) => {
    for (let k = 0; k < 3; k++) u[U.view + k * 4 + i] = row[k]
    u[U.view + 12 + i] = -dot(row, eye)
  })
  u[U.view + 14] += zb
  u.set(eye, U.eye)
  u.set([...r, tall], U.basis)
  u.set([...up, aspect], U.basis + 4)
  u.set(f, U.basis + 8)
}

// A second view for recorded jumps. Track the point under the hips
// along the original heading. Turning with the deck would hide the spin.
// From behind, each step around the rider is 22.5 degrees.
export function grabView(g, U, M, aspect, kind, right, heading) {
  // Indy, Mute, Stalefish, melon and Japan, in grip order.
  const turn = right ? [0, -1.5, -1.5, 1.5, -6.5, 0.15] : [0, 1.5, -5, 7, 6.5, -0.15]
  const angle = (turn[kind] * Math.PI) / 8 - heading
  const u = g.uni,
    m = g.motion()
  const x = m[M.x] - u[U.org],
    y = m[M.y] - u[U.org + 1],
    z = m[M.z] - u[U.org + 2]
  const near = 4.2
  const eye = [x + near * Math.sin(angle), y + 0.24, z + near * Math.cos(angle)]
  aim(g, U, eye, [x, y + 0.84, z], Math.max(0.254, (kind === 5 ? 0.324 : 0.278) / aspect), aspect)
}

// Draw IDs through the same depth samples as the game. Keep them out
// of the exposure curve. A normal draw discards depth after the resolve.
export function masks(r) {
  const { gl, film, canvas } = r
  const { width: w, height: h } = canvas
  film.release = () => {}
  const ids = gl.createFramebuffer(), colour = gl.createRenderbuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, ids)
  gl.bindRenderbuffer(gl.RENDERBUFFER, colour)
  gl.renderbufferStorageMultisample(gl.RENDERBUFFER, film.samples, gl.RGB8, w, h)
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, colour)
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, film.depth)
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('missing depth samples')
  gl.bindRenderbuffer(gl.RENDERBUFFER, null)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  return {
    begin() {
      gl.bindFramebuffer(gl.FRAMEBUFFER, ids)
      gl.clear(gl.COLOR_BUFFER_BIT)
    },
    end() {
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null)
      gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT,gl.NEAREST)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      if (gl.getError()) throw Error('lost mask')
    },
  }
}

// The last triangles in the rider are the deck. Read its silhouette
// before and after the patch of fine snow covers the submerged part.
// Neither pass moves the board or changes its bend.
export function readDeck(r, stride) {
  const { gl, canvas, body }=r
  const start=body.ix.findIndex(i=>body.v[i*stride+6]===5)
  if(start<=0||start%3!==0||body.ix.slice(start).some(i=>body.v[i*stride+6]!==5))throw Error('deck missing')
  const w=canvas.width,h=canvas.height
  const {film}=r
  const fixed=film.format===gl.SRGB8_ALPHA8
  const bytes=()=>fixed ? new Uint8Array(4*w*h) : new Float32Array(4*w*h)
  const mask=bytes(),snow=bytes()
  const read=(to)=>{
    film.resolve()
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,film.image)
    gl.readPixels(0,0,w,h,gl.RGBA,fixed ? gl.UNSIGNED_BYTE : gl.FLOAT,to)
    gl.bindFramebuffer(gl.FRAMEBUFFER,film.target)
  }
  const normal=r.elements
  let board=false,over=false
  function measure(count,first,n){
    if(count===body.indices){
      normal.call(this,count-start,2*start)
      if(gl.getParameter(gl.FRAMEBUFFER_BINDING)===film.target){
        read(mask)
        board=true
      }
      return
    }
    normal.call(this,count,first,n)
    if(count===r.patchCount&&board){
      read(snow)
      over=true
    }
  }
  // An edge pixel can get brighter when unfilled samples turn white.
  // Leave one pixel out all along the outline.
  const clear=j=>mask[j]+mask[j+1]+mask[j+2]===0
  return (draw,pixel)=>{
    board=over=false
    r.elements=measure
    try {draw()} finally {r.elements=normal}
    if(!over||gl.getError())throw Error('snow pass missing')
    for(let j=0;j<mask.length;j+=4){
      if(clear(j)||clear(j+4)||clear(j-4)||clear(j+4*w)||clear(j-4*w)) continue
      const seen=mask[j]===snow[j]&&mask[j+1]===snow[j+1]&&mask[j+2]===snow[j+2]
      pixel(j/4,seen)
    }
  }
}

/**
 * Where the cameras stand: metres ahead of, to the right of and above the hips, and tan of half the lens. Two more
 * numbers look past the rider instead, that many metres to the right and up.
 */
const CAMERAS = {
  behind: [-3.4, 0, 0.5, 0.36],
  ahead: [3.4, 0, 1.0, 0.36],
  left: [0.3, -3.4, 0.35, 0.36],
  right: [0.3, 3.4, 0.35, 0.36],
  over: [-1.2, 0.3, 3.6, 0.36],
  face: [1.7, 0.5, 0.55, 0.3],
  back: [-1.7, 0.6, 0.6, 0.3],
}

/** What the thumbs do in each script, given the readout, seconds since it was ready, and a scratch object. */
const SCRIPTS = {
  /** Full lean one way then the other, `half` seconds each. */
  carve: (h, t, o) => [(Math.floor(t / (o.half ?? 1.1)) % 2 ? -1 : 1) * (o.first ?? 1) * (o.depth ?? 1), 0, 0],
  /** Hold one edge. */
  hold: (h, t, o) => [(o.first ?? 1) * (o.depth ?? 1), 0, 0],
  straight: () => [0, 0, 0],
  /** Hold an edge until it goes, then throw it over to the other one and catch it. */
  yank: (h, t, o) => [h.loose > 0.4 || o.gone ? ((o.gone = true), -1) : 1, 0, 0],
  /** On a rail, turn the board across it. */
  slide: (h, t, o) => [t > (o.wait ?? 0.05) ? (o.first ?? 1) : 0, 0, 0],
  /** Jump at once, then `flags` once in the air, holding a grab if asked. */
  jump: (h, t, o, m) => {
    if (h.air === 0 && !m.up) {
      m.up = t > 0.3
      return [0, 0, m.up ? 1 : 0]
    }
    if (h.air > (o.wait ?? 0.03) && !m.sent) {
      m.sent = true
      return [0, o.grab ? 1 : 0, o.flags ?? 0]
    }
    return [0, o.grab && h.air > 0 && h.air < (o.until ?? 9) ? 1 : 0, 0]
  },
}

/**
 * Ride and photograph.
 * @param o.seed, o.mode mountain and mode (RUN practice is 35)
 * @param o.at metres of the run where the script begins; o.chunk waits for a kind of chunk instead
 * @param o.when a field of the readout that starts the script once it is above zero, such as 'grind'
 * @param o.times seconds into the script to photograph
 * @param o.cams names from CAMERAS, numbers like the ones in it, or 'chase' for the game's own camera
 * @param o.plain leaves out the line of numbers
 */
export async function shoot(o) {
  const { game, renderer, begin, U, D } = window.japow
  const cams = o.cams ?? ['behind', 'ahead', 'left'],
    W = o.w ?? 400,
    H = o.h ?? 340,
    cols = o.times.length
  let sheet = document.getElementById('sheet')
  if (!sheet) {
    sheet = document.body.appendChild(document.createElement('canvas'))
    sheet.id = 'sheet'
  }
  sheet.width = W * cols
  sheet.height = H * cams.length
  sheet.style.cssText = 'position:fixed;left:0;top:0;z-index:99999'
  const ink = sheet.getContext('2d')
  const mode = o.mode ?? 3
  game.start(o.seed ?? 4242, mode + (o.add ?? 32))
  for (let i = 0; i < 4000; i++) {
    const k = game.build(64)
    if (k === -2) break
    if (k >= 0) renderer.strip(k, game.stage)
  }
  renderer.freshTrail = true
  renderer.lastEye = null
  // The readout is the last frame's until one has run.
  game.frame(1 / 60, 0, 0, 0, renderer.aspect, 330, 1)
  const dt = 1 / 60,
    memory = {},
    log = []
  let start = -1,
    t = 0,
    shot = 0
  for (let i = 0; i < 60 * (o.limit ?? 150) && shot < cols; i++) {
    for (let j = 0; j < 2; j++) {
      const k = game.build(3)
      if (k >= 0) renderer.strip(k, game.stage)
    }
    let h = game.hud
    if (start < 0) {
      const off = h.world % 60
      const ready = o.chunk === undefined ? h.metres > (o.at ?? 40) : h.chunk === o.chunk && off > (o.off ?? 20) && h.metres > (o.at ?? 0)
      if (o.when ? h[o.when] > 0 : ready && h.air === 0 && h.tumble <= 0) start = t
    }
    const since = start < 0 ? -1 : t - start
    const risky = o.line !== 'safe'
    const guide = () => {
      const s = (o.add ?? 32) >= 16 ? game.aim(o.look ?? 13, risky) * 3.2 : game.guide()
      return Math.max(-1, Math.min(1, s))
    }
    const [steer, hold, flags] = since < 0 || o.script === 'line' ? [guide(), 0, 0] : SCRIPTS[o.script](h, since, o, memory)
    game.frame(dt, steer, hold, flags, renderer.aspect, 330, 1)
    t += dt
    h = game.hud
    if (since < 0 || since < o.times[shot]) continue
    const B = game.uni.subarray(U.rider, U.rider + 12),
      hip = [B[3] + B[1] * 0.95, B[7] + B[5] * 0.95, B[11] + B[9] * 0.95]
    const f = [Math.sin(h.dir), -0.3, -Math.cos(h.dir)],
      r = [Math.cos(h.dir), 0, Math.sin(h.dir)]
    const save = game.uni.slice(0, 80)
    cams.forEach((name, row) => {
      if (name !== 'chase') {
        const [a, b, c, lens, side = 0, up = 0] = CAMERAS[name] ?? name,
          k = o.zoom ?? 1
        const to = [hip[0], hip[1] - (o.drop ?? 0.1), hip[2]]
        const eye = to.map((v, i) => v + (f[i] * a + r[i] * b + (i === 1 ? c : 0)))
        const look = to.map((v, i) => v + r[i] * side + (i === 1 ? up : 0))
        aim(game, U, eye, look, lens / k, renderer.aspect)
      }
      if (row === 0) renderer.freshTrail = true
      renderer.draw(game, dt)
      renderer.gl.finish()
      const c = renderer.canvas,
        k = Math.max(W / c.width, H / c.height),
        sw = W / k,
        sh = H / k
      ink.drawImage(c, (c.width - sw) / 2, (c.height - sh) / 2, sw, sh, shot * W, row * H, W, H)
      ink.fillStyle = '#d00'
      ink.font = '12px sans-serif'
      if (row === 0 && !o.plain)
        ink.fillText(
          `${o.times[shot]}s ${(h.speed * 3.6).toFixed(0)}km/h lean ${h.lean.toFixed(2)} laid ${h.laid.toFixed(2)} wear ${h.wear.toFixed(2)}${h.air ? ' air ' + h.air.toFixed(2) : ''}${h.tumble > 0 ? ' FALL' : ''}`,
          shot * W + 5,
          14,
        )
      game.uni.set(save, 0)
    })
    log.push([o.times[shot], +h.metres.toFixed(0), h.chunk, +h.lean.toFixed(2), +h.air.toFixed(2), +h.tumble.toFixed(2)])
    shot++
  }
  return { shot, log, size: [sheet.width, sheet.height], tris: renderer.tris, calls: renderer.calls, D: !!D }
}

// The difference between two draws with the shadows and snow held still.
export function riderPixels(g, r) {
  const { gl, canvas } = r
  const w = canvas.width,
    h = canvas.height
  function pixels() {
    r.draw(g, 0)
    const data = new Uint8Array(w * h * 4)
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data)
    return data
  }

  r.freshTrail = r.freshEye = true
  const shown = pixels(),
    draw = r.drawRider
  let bare
  try {
    r.drawRider = (pass, game) => {
      if (pass !== 'rider') draw.call(r, pass, game)
    }
    bare = pixels()
  } finally {
    r.drawRider = draw
  }
  r.draw(g, 0)
  const body = []
  for (let j = 0; j < shown.length; j += 4) {
    if (
      Math.abs(shown[j] - bare[j]) + Math.abs(shown[j + 1] - bare[j + 1]) + Math.abs(shown[j + 2] - bare[j + 2]) <=
      12
    )
      continue
    const k = j / 4
    body.push([(((k % w) + 0.5) * innerWidth) / w, ((h - 0.5 - Math.floor(k / w)) * innerHeight) / h])
  }
  if (body.length < 100) throw Error('no rider')
  return body
}
