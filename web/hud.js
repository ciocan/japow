// The page's readout: score, flock, callouts, the fox's trust, and the end of a run.

const $ = (id) => document.getElementById(id)
const PLACES = [['Powder bowl', '粉雪'], ['Birch glade', '白樺'], ['Pillow storm', '吹雪'], ['Golden gully', '夕焼'], ['Lantern night', '灯籠'],
  ['Fun park', '遊園'], ['Carving piste', '圧雪'], ['Snow monsters', '樹氷'], ['Twilight pipe', '薄明']]
const GRABS = ['', 'indy', 'mute', 'stalefish', 'melon', 'japan']
// Shown the first two times a zone comes round.
const TIPS = {
  0: ['Go through the gates', 'Off line? Jump the fence'],
  5: ['Tricks score double in here', 'Ride up a ramp to slide its rail', 'Flick your right thumb to flip or spin'],
  6: ['Lean hard, then swap edges to link carves', 'Pull down to press, then slide to butter', 'Butter half a turn to carve the mirror image'],
  8: ['Carve up a wall and jump at the top'],
}
const PAW = '<svg viewBox="0 0 32 32"><path d="M16 15c4 0 8 5 8 9 0 3-3 4-5 3s-4-1-6 0-5 0-5-3c0-4 4-9 8-9zM6 12c2 0 3.500 2 3.500 4S8 19 6.500 19 3 17 3 15s1-3 3-3zm20 0c2 0 3 1 3 3s-2 4-3.500 4-3-1-3-3 1.500-4 3.500-4zM12 4c2 0 3 2 3 4.500S14 13 12.500 13 9 11 9 8.500 10 4 12 4zm8 0c2 0 3 2 3 4.500S21 13 19.500 13 17 11 17 8.500 18 4 20 4z"/></svg>'

/** Name a trick from signed half turns and packed flips, as Game.land reports it. */
export function nameTrick(half, packed) {
  const kind = ((packed % 10) + 10) % 10, grab = GRABS[kind] ?? ''
  const flips = Math.round((packed - kind) / 10)
  const words = []
  if (flips) words.push(['', '', 'Double ', 'Triple ', 'Quad '][Math.min(Math.abs(flips), 4)] + (flips > 0 ? 'backflip' : 'front flip'))
  if (half) words.push((flips ? '' : half < 0 ? 'Frontside ' : 'Backside ') + Math.abs(half) * 180)
  if (grab) words.push(words.length ? grab : `${grab} grab`)
  const text = words.join(' ') || 'Big air'
  return text[0].toUpperCase() + text.slice(1)
}

/** Name a slide from its packed code: 10 for a rail or 20 for a box, plus 1 when ridden sideways. */
export function nameSlide(code) { return { 10: 'Rail 50-50', 11: 'Boardslide', 20: 'Box 50-50', 21: 'Box slide' }[code] ?? 'Slide' }

export function nameButter(half) { return half ? `Butter ${Math.abs(half) * 180}` : 'Tail press' }

export class Hud {
  constructor() {
    this.score = -1; this.flock = -1; this.paws = -1; this.shown = 0
    this.best = 0; this.top = 0; this.passed = 0; this.runs = 0
    try { this.top = Number(localStorage.getItem('japow-gates')) || 0 } catch { /* storage can be blocked */ }
    // The game was spelled differently at first; a best score from then still counts.
    try { this.best = Number(localStorage.getItem('japow-best') ?? localStorage.getItem(Object.keys(localStorage).find((k) => /^jap.w-best$/.test(k)))) || 0 } catch { /* storage can be blocked */ }
    $('fox').lastElementChild.innerHTML = PAW.repeat(6)
    $('tip').addEventListener('animationend', () => this.tip())
    this.reset()
  }

  reset() { this.runs++; this.passed = 0; $('gates').textContent = '0'; $('pads').classList.toggle('new', this.runs < 6); this.tips = []; this.trick = null; this.shown = 0; this.score = -1; this.combo = 0; $('calls').textContent = ''; $('combo').classList.remove('on'); $('tip').classList.remove('on') }

  best_of(name, points) { if (!this.trick || points > this.trick.points) this.trick = { name, points } }

  screen(name) {
    document.body.dataset.screen = name
    $('over').hidden = name !== 'over'
    $('paused').hidden = name !== 'paused'
  }

  call(text, points) {
    const d = document.createElement('div')
    d.textContent = text
    if (points) { const s = document.createElement('small'); s.textContent = `+${points.toLocaleString('en')}`; d.append(s) }
    // One callout at a time: a new one replaces what is still fading.
    $('calls').replaceChildren(d)
  }

  place(zone) {
    const p = $('place')
    p.firstElementChild.textContent = PLACES[zone][0]
    p.lastElementChild.textContent = PLACES[zone][1]
    this.told ??= {}
    this.told[zone] = (this.told[zone] ?? 0) + 1
    p.classList.remove('on')
    void p.offsetWidth
    p.classList.add('on')
    this.tips = this.told[zone] <= 2 ? [...(TIPS[zone] ?? [])] : []
    this.tip()
  }

  /** Show the next tip in line, if there is one. */
  tip() {
    const e = $('tip'), text = this.tips?.shift()
    e.classList.remove('on')
    if (!text) return
    e.textContent = text
    void e.offsetWidth
    e.classList.add('on')
  }

  event([code, a, b, points]) {
    switch (code) {
      case 3: {
        const name = nameTrick(a, b)
        this.best_of(name, points)
        this.call(name, points)
        break
      }
      case 15: this.best_of(nameSlide(a), points); this.call(nameSlide(a), points); break
      // A negative depth means the rider was switch.
      case 16: if (a > 1 || Math.abs(b) > 1.16) this.call(`${b < 0 ? 'Mirror carve' : b > 1.16 ? 'Laid-out carve' : 'Carve'}${a > 1 ? ` x${a}` : ''}`, points); break
      case 17: this.best_of(nameButter(a), points); this.call(nameButter(a), points); break
      // A negative count means the fence was jumped.
      case 5: if (b < 0) this.call('Over the fence', points); break
      case 7: this.call(a === 0 ? 'Tree shake' : 'Birch brush', points); break
      case 8: this.call('Close one', points); break
      case 9: this.call('Deep carve', points); break
      case 10: this.place(a); break
      case 11: $('fox').firstElementChild.textContent = 'Follow the fox'; break
      case 12: this.call('The fox trusts you', points); break
    }
  }

  /** Draw the rings under the thumbs, or where the thumbs should go. */
  pads(input) {
    const [l, r] = $('pads').children, reach = input.reach
    const put = (e, t, dx, dy) => {
      e.classList.toggle('on', !!t)
      e.style.transform = t ? `translate(${(e.offsetLeft ? t.x0 - e.offsetLeft - 60 : 0).toFixed(1)}px, ${(t.y0 - e.offsetTop - 60).toFixed(1)}px)` : ''
      e.children[1].style.transform = t ? `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)` : ''
    }
    const hold = (v, most) => Math.max(-most, Math.min(most, v))
    put(l, input.left, input.left ? hold(input.left.x - input.left.x0, reach) : 0, input.pull ? 34 : 0)
    put(r, input.right, input.right ? hold(input.right.x - input.right.x0, 40) : 0, input.right ? hold(input.right.y - input.right.y0, 40) : 0)
  }

  frame(h, dt) {
    if (h.gates !== this.passed && h.mode === 1) {
      this.passed = h.gates
      const e = $('gates')
      e.textContent = h.gates
      e.classList.remove('on'); void e.offsetWidth; e.classList.add('on')
    }
    // Points roll up rather than jump.
    this.shown += (h.score - this.shown) * (1 - Math.exp(-9 * dt))
    if (h.score - this.shown < 1) this.shown = h.score
    const score = Math.floor(this.shown)
    if (score !== this.score) { this.score = score; $('score').textContent = score.toLocaleString('en') }
    if (h.flock !== this.flock) {
      const f = $('flock')
      while (f.querySelectorAll('i').length > h.flock) f.querySelector('i').remove()
      for (let n = f.querySelectorAll('i').length; n < h.flock; n++) f.prepend(document.createElement('i'))
      let b = f.querySelector('b')
      if (!b) f.append(b = document.createElement('b'))
      b.textContent = h.flock ? `x${h.flock + 1}` : 'No birds left'
      f.classList.toggle('none', !h.flock)
      this.flock = h.flock
    }
    // The bar under the combo is the time left to add to it.
    const combo = h.mode === 1 && h.combo > 1 ? h.combo : 0
    if (combo !== this.combo) {
      $('combo').classList.toggle('on', combo > 0)
      if (combo) $('combo').firstElementChild.textContent = `${combo} trick combo`
      this.combo = combo
    }
    if (combo) $('combo').lastElementChild.style.transform = `scaleX(${h.comboLeft.toFixed(3)})`
    const paws = h.fox < 0 || h.mode !== 1 ? -1 : Math.floor(h.fox * 6 + 0.02)
    if (paws !== this.paws) {
      $('fox').classList.toggle('on', paws >= 0)
      ;[...$('fox').lastElementChild.children].forEach((e, i) => e.classList.toggle('in', i < paws))
      this.paws = paws
    }
  }

  over(h) {
    const points = Math.floor(h.score), record = points > this.best, gates = h.gates
    $('points').textContent = gates
    $('record').textContent = `${gates === 1 ? 'gate' : 'gates'}${gates > this.top ? ', a new best' : this.top ? `, best ${this.top}` : ''}`
    if (gates > this.top) { this.top = gates; try { localStorage.setItem('japow-gates', String(gates)) } catch { /* fine without it */ } }
    $('far').textContent = `${Math.floor(h.metres).toLocaleString('en')} m`
    $('most').textContent = points.toLocaleString('en')
    $('most').classList.toggle('record', record)
    $('trick').textContent = this.trick?.name ?? 'None yet'
    if (record) { this.best = points; try { localStorage.setItem('japow-best', String(points)) } catch { /* fine without it */ } }
    this.screen('over')
  }
}

/** The title: torii-red letters under fresh snow, a paw for the dot of the j, and a bird. */
export function drawLogo(canvas) {
  const W = 1120, H = 470, base = 336
  canvas.width = W; canvas.height = H
  const c = canvas.getContext('2d', { willReadFrequently: true })
  c.font = '100px "Mochiy Pop One", "Arial Rounded MT Bold", sans-serif'
  const size = Math.min(100 * (W - 150) / c.measureText('japow').width, 330)
  const font = `${size}px "Mochiy Pop One", "Arial Rounded MT Bold", sans-serif`
  const sheet = () => { const k = document.createElement('canvas'); k.width = W; k.height = H; const x = k.getContext('2d', { willReadFrequently: true }); x.font = font; return x }
  const word = sheet()
  const width = word.measureText('japow').width, left = (W - width) / 2 + 6, j = word.measureText('j').width
  word.fillText('japow', left, base)
  // Lift the dot off the j: clear from the top of its columns to the first gap.
  const jx = Math.max(Math.floor(left - 40), 0), jw = Math.ceil(j + 34)
  let px = word.getImageData(jx, 0, jw, H).data
  const row = (y) => { for (let x = 0; x < jw; x++) if (px[(y * jw + x) * 4 + 3] > 40) return true; return false }
  let y = 0
  while (y < H && !row(y)) y++
  const dotTop = y
  while (y < H && row(y)) y++
  const dotBottom = y
  let sum = 0, n = 0
  for (let yy = dotTop; yy < dotBottom; yy++) for (let x = 0; x < jw; x++) if (px[(yy * jw + x) * 4 + 3] > 128) { sum += x; n++ }
  const dotX = jx + (n ? sum / n : jw / 2)
  if (dotBottom < base - 60) word.clearRect(jx, 0, jw, dotBottom + 1)
  const all = word.getImageData(0, 0, W, H).data

  const stroke = (w, colour) => {
    const s = sheet()
    s.drawImage(word.canvas, 0, 0)
    s.globalCompositeOperation = 'source-in'
    s.fillStyle = colour
    s.fillRect(0, 0, W, H)
    for (let a = 0; a < 40; a++) c.drawImage(s.canvas, Math.cos(a / 40 * 6.2832) * w, Math.sin(a / 40 * 6.2832) * w)
    return s.canvas
  }
  stroke(17, '#17326b')
  const face = sheet()
  face.drawImage(word.canvas, 0, 0)
  face.globalCompositeOperation = 'source-in'
  const g = face.createLinearGradient(0, base - 230, 0, base + 70)
  g.addColorStop(0, '#f2583a'); g.addColorStop(0.62, '#dd3a24'); g.addColorStop(1, '#a92616')
  face.fillStyle = g
  face.fillRect(0, 0, W, H)
  c.drawImage(face.canvas, 0, 0)

  // Snow settles on whatever faces the sky with nothing just above it.
  const tops = []
  for (let x = 0; x < W; x += 3) {
    for (let yy = 1; yy < base - 40; yy++) {
      if (all[(yy * W + x) * 4 + 3] > 128 && all[((yy - 1) * W + x) * 4 + 3] <= 128) { tops.push([x, yy]); break }
    }
  }
  const lump = (x) => 0.62 + 0.38 * Math.sin(x * 0.052) * Math.sin(x * 0.021 + 2)
  // Steep shoulders hold less, so thickness follows how level the lettering is there.
  const thick = tops.map(([x, yy], i) => {
    const a = tops[Math.max(i - 5, 0)], b = tops[Math.min(i + 5, tops.length - 1)]
    const slope = Math.abs((b[1] - a[1]) / Math.max(b[0] - a[0], 1))
    return b[0] - a[0] > 40 ? 0 : Math.max(0, 1 - slope * 0.75) * (15 + 13 * lump(x))
  })
  const pile = (grow, dy, colour) => { c.fillStyle = colour; tops.forEach(([x, yy], i) => { if (thick[i] > 2) { c.beginPath(); c.arc(x, yy + 3 + dy, thick[i] + grow, 0, 7); c.fill() } }) }
  pile(9, 0, '#17326b')
  c.globalCompositeOperation = 'source-over'
  c.drawImage(face.canvas, 0, 0)
  pile(0, 3, '#b9d2ee')
  pile(-2, -3, '#ffffff')

  const paw = (x, yy, s, grow, colour) => {
    c.fillStyle = colour
    c.beginPath(); c.ellipse(x, yy + 9 * s, 24 * s + grow, 20 * s + grow, 0, 0, 7); c.fill()
    for (const [dx, dy, r] of [[-29, -9, -0.5], [-11, -27, -0.15], [12, -27, 0.15], [30, -9, 0.5]]) { c.beginPath(); c.ellipse(x + dx * s, yy + dy * s, 9 * s + grow, 12.5 * s + grow, r, 0, 7); c.fill() }
  }
  const py = (dotTop + dotBottom) / 2 - 10
  paw(dotX, py, 1.28, 15, '#17326b'); paw(dotX, py, 1.28, 0, '#ffc94d')

  // A shima-enaga, sitting on the last letter.
  const spot = tops.filter(([x]) => x > left + width * 0.86 && x < left + width * 0.93).sort((a, b) => a[1] - b[1])[0] ?? [left + width * 0.9, base - 200]
  const [bx, by] = [spot[0], spot[1] - 58]
  c.lineCap = 'round'
  c.strokeStyle = '#17326b'; c.lineWidth = 22; c.beginPath(); c.moveTo(bx + 30, by - 14); c.lineTo(bx + 104, by - 74); c.stroke()
  c.strokeStyle = '#f4f8ff'; c.lineWidth = 7; c.beginPath(); c.moveTo(bx + 34, by - 18); c.lineTo(bx + 98, by - 69); c.stroke()
  c.fillStyle = '#17326b'; c.beginPath(); c.ellipse(bx, by, 62, 57, 0, 0, 7); c.fill()
  c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(bx, by, 51, 46, 0, 0, 7); c.fill()
  c.fillStyle = '#d5e4f6'; c.beginPath(); c.ellipse(bx + 6, by + 24, 36, 18, 0, 0, 7); c.fill()
  c.fillStyle = '#fff'; c.beginPath(); c.ellipse(bx - 4, by + 13, 42, 24, 0, 0, 7); c.fill()
  c.fillStyle = '#4a3a3c'; c.beginPath(); c.ellipse(bx + 34, by + 2, 11, 23, -0.5, 0, 7); c.fill()
  c.fillStyle = '#10131f'
  for (const ex of [-29, 4]) { c.beginPath(); c.arc(bx + ex, by - 8, 6.5, 0, 7); c.fill() }
  c.beginPath(); c.moveTo(bx - 19, by + 0); c.lineTo(bx - 7, by + 0); c.lineTo(bx - 13, by + 9); c.fill()
  c.fillStyle = '#fff'; for (const ex of [-31, 2]) { c.beginPath(); c.arc(bx + ex, by - 10.5, 2, 0, 7); c.fill() }
}
