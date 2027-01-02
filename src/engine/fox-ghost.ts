// A best ride stays on this device. Blood packs a pose into 80 bytes and
// blends the joints at the time on the rider's clock, even after a pause.
import { U, type Readout } from './module'
import { BONES, PARTS, POSE_BYTES, mix, pack, stand, unpack } from './pose'

const HEAD = 16 // time and the three coordinates of the board, in seconds and metres
const STRIDE = HEAD + POSE_BYTES
const WORDS = STRIDE / 4
const SAMPLES = 3072 // 256 seconds at 12 poses a second
type Board = Pick<Readout, 'clock' | 'x' | 'y' | 'z'>

export class FoxRecording {
  private bytes = new Uint8Array(STRIDE * SAMPLES)
  private coords = new Float32Array(this.bytes.buffer)
  private count = 0
  private next = 0
  private gap = 1 / 12

  reset() {
    this.count = this.next = 0
    this.gap = 1 / 12
  }

  sample(h: Board, uni: Float32Array) {
    if (h.clock < this.next) return
    if (this.count === SAMPLES) {
      // A long wait on the slope costs detail instead of cutting off the finish.
      for (let i = 1; i < SAMPLES / 2; i++) this.bytes.copyWithin(i * STRIDE, 2 * i * STRIDE, (2 * i + 1) * STRIDE)
      this.count /= 2
      this.gap *= 2
    }
    const at = this.count * WORDS
    this.coords[at] = h.clock
    this.coords[at + 1] = h.x
    this.coords[at + 2] = h.y
    this.coords[at + 3] = h.z
    this.bytes.set(pack(uni, U.rider), this.count * STRIDE + HEAD)
    this.count++
    this.next = Math.max(this.next + this.gap, h.clock + this.gap / 2)
  }

  finish() {
    return this.count >= 2 ? this.bytes.slice(0, this.count * STRIDE) : null
  }
}

/** Encode only at the finish. A long ride will not fit in one call to fromCharCode. */
export function encodeRide(bytes: Uint8Array) {
  let text = ''
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(text)
}

export function decodeRide(raw: unknown) {
  if (typeof raw !== 'string' || raw.length > (4 * SAMPLES * STRIDE) / 3) return null
  let text
  try {
    text = atob(raw)
  } catch {
    return null
  }
  if (text.length < 2 * STRIDE || text.length % STRIDE) return null
  const bytes = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i)
  return readFrames(bytes)
}

export function readFrames(bytes: unknown) {
  if (
    !(bytes instanceof Uint8Array) ||
    !(bytes.buffer instanceof ArrayBuffer) ||
    bytes.byteOffset !== 0 ||
    bytes.byteLength !== bytes.buffer.byteLength ||
    bytes.length < 2 * STRIDE ||
    bytes.length > SAMPLES * STRIDE ||
    bytes.length % STRIDE
  )
    return null
  // Any packed pose can be drawn. Its time and place must make sense too.
  const data = new Float32Array(bytes.buffer)
  let last = -1
  for (let i = 0; i < data.length; i += WORDS) {
    const t = data[i]
    if (!Number.isFinite(t) || t < 0 || t <= last) return null
    for (let k = 1; k <= 3; k++) if (!(Math.abs(data[i + k]) < 10000)) return null
    last = t
  }
  return bytes as Uint8Array<ArrayBuffer>
}

export class Ghost {
  private bytes = new Uint8Array(0)
  private coords = new Float32Array(0)
  private a = new Float32Array(PARTS)
  private b = new Float32Array(PARTS)
  private pose = new Float32Array(PARTS)
  private cursor = 0
  private at = -1
  readonly body = new Float32Array(BONES)
  on = false
  opacity = 0

  get ready() {
    return this.bytes.length > 0
  }

  load(frames: Uint8Array<ArrayBuffer> | null, on = false) {
    this.bytes = frames ?? new Uint8Array(0)
    this.coords = new Float32Array(this.bytes.buffer, this.bytes.byteOffset, this.bytes.byteLength / 4)
    this.cursor = 0
    this.at = -1
    this.opacity = 0
    this.on = on && this.ready
  }

  frame(h: Board, uni: Float32Array) {
    this.opacity = 0
    if (!this.on || !this.ready) return
    const v = this.coords,
      time = h.clock
    if (time < v[0] || time > v[v.length - WORDS]) return
    let i = this.cursor
    if (v[i] > time) i = 0
    while (i + 2 * WORDS < v.length && v[i + WORDS] < time) i += WORDS
    this.cursor = i
    const k = (time - v[i]) / (v[i + WORDS] - v[i])
    const x = v[i + 1] + (v[i + WORDS + 1] - v[i + 1]) * k,
      y = v[i + 2] + (v[i + WORDS + 2] - v[i + 2]) * k,
      z = v[i + 3] + (v[i + WORDS + 3] - v[i + 3]) * k
    // Keep the rider visible where the two boards meet. Never fill the
    // camera with a ghost coming from behind.
    const gap = Math.hypot(x - h.x, z - h.z)
    const dx = x - uni[U.org],
      dy = y - uni[U.org + 1],
      dz = z - uni[U.org + 2]
    const depth =
      (dx - uni[U.eye]) * uni[U.basis + 8] +
      (dy - uni[U.eye + 1]) * uni[U.basis + 9] +
      (dz - uni[U.eye + 2]) * uni[U.basis + 10]
    const fade = Math.min(1, (gap - 0.65) / 1.8, (54 - gap) / 20, (depth - 2) / 3)
    if (fade <= 0) return
    if (i !== this.at) {
      const o = i * 4 + HEAD
      unpack(this.bytes.subarray(o, o + POSE_BYTES), this.a)
      unpack(this.bytes.subarray(o + STRIDE, o + STRIDE + POSE_BYTES), this.b)
      this.at = i
    }
    mix(this.a, this.b, k, this.pose)
    stand(this.pose, dx, dy, dz, this.body)
    this.opacity = fade
  }
}
