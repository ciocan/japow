function pen(canvas: HTMLCanvasElement) {
  const c = canvas.getContext('2d', { willReadFrequently: true })
  if (!c) throw new Error('This browser has no 2D canvas.')
  return c
}

/** How deep the snow lies along the word, uneven but the same every time. */
const lump = (x: number) => 0.62 + 0.38 * Math.sin(x * 0.052) * Math.sin(x * 0.021 + 2)

/** The title: torii-red letters under fresh snow, a paw for the dot of the j, and a bird. */
export function drawLogo(canvas: HTMLCanvasElement) {
  const W = 1120,
    H = 470,
    base = 336
  canvas.width = W
  canvas.height = H
  const c = pen(canvas)
  c.font = '100px "Mochiy Pop One", "Arial Rounded MT Bold", sans-serif'
  const size = Math.min((100 * (W - 150)) / c.measureText('japow').width, 330)
  const font = `${size}px "Mochiy Pop One", "Arial Rounded MT Bold", sans-serif`
  const sheet = () => {
    const k = document.createElement('canvas')
    k.width = W
    k.height = H
    const x = pen(k)
    x.font = font
    return x
  }
  const word = sheet()
  const width = word.measureText('japow').width,
    left = (W - width) / 2 + 6,
    j = word.measureText('j').width
  word.fillText('japow', left, base)
  // Lift the dot off the j: clear from the top of its columns to the first gap.
  const jx = Math.max(Math.floor(left - 40), 0),
    jw = Math.ceil(j + 34)
  const px = word.getImageData(jx, 0, jw, H).data
  const row = (y: number) => {
    for (let x = 0; x < jw; x++) if (px[(y * jw + x) * 4 + 3] > 40) return true
    return false
  }
  let y = 0
  while (y < H && !row(y)) y++
  const dotTop = y
  while (y < H && row(y)) y++
  const dotBottom = y
  let sum = 0,
    n = 0
  for (let yy = dotTop; yy < dotBottom; yy++)
    for (let x = 0; x < jw; x++)
      if (px[(yy * jw + x) * 4 + 3] > 128) {
        sum += x
        n++
      }
  const dotX = jx + (n ? sum / n : jw / 2)
  if (dotBottom < base - 60) word.clearRect(jx, 0, jw, dotBottom + 1)
  const all = word.getImageData(0, 0, W, H).data

  const stroke = (w: number, colour: string) => {
    const s = sheet()
    s.drawImage(word.canvas, 0, 0)
    s.globalCompositeOperation = 'source-in'
    s.fillStyle = colour
    s.fillRect(0, 0, W, H)
    for (let a = 0; a < 40; a++) c.drawImage(s.canvas, Math.cos((a / 40) * 6.2832) * w, Math.sin((a / 40) * 6.2832) * w)
    return s.canvas
  }
  stroke(17, '#17326b')
  const face = sheet()
  face.drawImage(word.canvas, 0, 0)
  face.globalCompositeOperation = 'source-in'
  const g = face.createLinearGradient(0, base - 230, 0, base + 70)
  g.addColorStop(0, '#f2583a')
  g.addColorStop(0.62, '#dd3a24')
  g.addColorStop(1, '#a92616')
  face.fillStyle = g
  face.fillRect(0, 0, W, H)
  c.drawImage(face.canvas, 0, 0)

  // Snow settles on whatever faces the sky with nothing just above it.
  const tops: [number, number][] = []
  for (let x = 0; x < W; x += 3) {
    for (let yy = 1; yy < base - 40; yy++) {
      if (all[(yy * W + x) * 4 + 3] > 128 && all[((yy - 1) * W + x) * 4 + 3] <= 128) {
        tops.push([x, yy])
        break
      }
    }
  }
  // Steep shoulders hold less, so thickness follows how level the lettering is there.
  const thick = tops.map(([x], i) => {
    const a = tops[Math.max(i - 5, 0)],
      b = tops[Math.min(i + 5, tops.length - 1)]
    const slope = Math.abs((b[1] - a[1]) / Math.max(b[0] - a[0], 1))
    return b[0] - a[0] > 40 ? 0 : Math.max(0, 1 - slope * 0.75) * (15 + 13 * lump(x))
  })
  const pile = (grow: number, dy: number, colour: string) => {
    c.fillStyle = colour
    tops.forEach(([x, yy], i) => {
      if (thick[i] > 2) {
        c.beginPath()
        c.arc(x, yy + 3 + dy, thick[i] + grow, 0, 7)
        c.fill()
      }
    })
  }
  pile(9, 0, '#17326b')
  c.globalCompositeOperation = 'source-over'
  c.drawImage(face.canvas, 0, 0)
  pile(0, 3, '#b9d2ee')
  pile(-2, -3, '#ffffff')

  const paw = (x: number, yy: number, s: number, grow: number, colour: string) => {
    c.fillStyle = colour
    c.beginPath()
    c.ellipse(x, yy + 9 * s, 24 * s + grow, 20 * s + grow, 0, 0, 7)
    c.fill()
    for (const [dx, dy, r] of [
      [-29, -9, -0.5],
      [-11, -27, -0.15],
      [12, -27, 0.15],
      [30, -9, 0.5],
    ]) {
      c.beginPath()
      c.ellipse(x + dx * s, yy + dy * s, 9 * s + grow, 12.5 * s + grow, r, 0, 7)
      c.fill()
    }
  }
  const py = (dotTop + dotBottom) / 2 - 10
  paw(dotX, py, 1.28, 15, '#17326b')
  paw(dotX, py, 1.28, 0, '#ffc94d')

  // A shima-enaga, sitting on the last letter.
  const spot = tops
    .filter(([x]) => x > left + width * 0.86 && x < left + width * 0.93)
    .sort((a, b) => a[1] - b[1])[0] ?? [left + width * 0.9, base - 200]
  const [bx, by] = [spot[0], spot[1] - 58]
  c.lineCap = 'round'
  c.strokeStyle = '#17326b'
  c.lineWidth = 22
  c.beginPath()
  c.moveTo(bx + 30, by - 14)
  c.lineTo(bx + 104, by - 74)
  c.stroke()
  c.strokeStyle = '#f4f8ff'
  c.lineWidth = 7
  c.beginPath()
  c.moveTo(bx + 34, by - 18)
  c.lineTo(bx + 98, by - 69)
  c.stroke()
  c.fillStyle = '#17326b'
  c.beginPath()
  c.ellipse(bx, by, 62, 57, 0, 0, 7)
  c.fill()
  c.fillStyle = '#ffffff'
  c.beginPath()
  c.ellipse(bx, by, 51, 46, 0, 0, 7)
  c.fill()
  c.fillStyle = '#d5e4f6'
  c.beginPath()
  c.ellipse(bx + 6, by + 24, 36, 18, 0, 0, 7)
  c.fill()
  c.fillStyle = '#fff'
  c.beginPath()
  c.ellipse(bx - 4, by + 13, 42, 24, 0, 0, 7)
  c.fill()
  c.fillStyle = '#4a3a3c'
  c.beginPath()
  c.ellipse(bx + 34, by + 2, 11, 23, -0.5, 0, 7)
  c.fill()
  c.fillStyle = '#10131f'
  for (const ex of [-29, 4]) {
    c.beginPath()
    c.arc(bx + ex, by - 8, 6.5, 0, 7)
    c.fill()
  }
  c.beginPath()
  c.moveTo(bx - 19, by + 0)
  c.lineTo(bx - 7, by + 0)
  c.lineTo(bx - 13, by + 9)
  c.fill()
  c.fillStyle = '#fff'
  for (const ex of [-31, 2]) {
    c.beginPath()
    c.arc(bx + ex, by - 10.5, 2, 0, 7)
    c.fill()
  }
}
