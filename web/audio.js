// Plays the voices Blood synthesises, over wind and snow that follow the ride, with a koto that
// improvises in a scale chosen by the zone.

const KOTO = 0, CHIRP = 1, BELL = 2, THUMP = 3, HISS = 4, YIP = 5
// Semitones from D. Bright "yo" by day, "in" for storm and dusk, and something between by night.
const SCALES = [[0, 2, 5, 7, 9], [0, 2, 4, 7, 9], [0, 1, 5, 7, 8], [0, 2, 3, 7, 8], [0, 3, 5, 7, 10],
  [0, 2, 4, 7, 9], [0, 2, 5, 7, 9], [0, 1, 5, 7, 10], [0, 3, 5, 7, 10]]
const BASE = 146.83
const BEAT = [0.34, 0.36, 0.42, 0.38, 0.44, 0.27, 0.32, 0.46, 0.33]

export class Sound {
  constructor(game) { this.game = game; this.on = true; this.zone = 0; this.lull = 1 }

  /** Browsers only allow sound after a tap, so this runs from the first one. */
  start() {
    if (this.ctx) { this.ctx.resume(); return }
    const Ctx = window.AudioContext ?? window.webkitAudioContext
    if (!Ctx) return
    const ctx = this.ctx = new Ctx({ latencyHint: 'interactive' })
    const g = this.game, rate = ctx.sampleRate
    const buffer = (data) => { const b = ctx.createBuffer(1, data.length, rate); b.copyToChannel(data, 0); return b }
    const voice = (kind, hz, seconds) => buffer(g.voice(kind, hz, rate, seconds))
    this.koto = [0, 7, 14, 21].map((n) => ({ hz: BASE * 2 ** ((n - 7) / 12), b: voice(KOTO, BASE * 2 ** ((n - 7) / 12), 2.6) }))
    this.chirp = voice(CHIRP, 3300, 0.3)
    this.bell = voice(BELL, 587.33, 2.6)
    this.thump = voice(THUMP, 100, 0.8)
    this.yip = voice(YIP, 620, 0.24)
    const hiss = voice(HISS, 100, 2.5)

    this.out = ctx.createGain()
    this.out.gain.value = this.on ? 0.9 : 0
    const limit = ctx.createDynamicsCompressor()
    limit.threshold.value = -12; limit.ratio.value = 5
    this.out.connect(limit).connect(ctx.destination)
    // Valley reverb: the soft noise, decaying.
    const tail = Float32Array.from({ length: Math.floor(rate * 2.2) }, (_, i) => hiss.getChannelData(0)[i] * Math.exp(-i / rate * 2.6))
    this.room = ctx.createConvolver()
    this.room.buffer = buffer(tail)
    const wet = ctx.createGain()
    wet.gain.value = 0.55
    this.room.connect(wet).connect(this.out)

    const layer = (type, hz, q) => {
      const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), v = ctx.createGain()
      src.buffer = hiss; src.loop = true; f.type = type; f.frequency.value = hz; f.Q.value = q; v.gain.value = 0
      src.connect(f).connect(v).connect(this.out)
      src.start(0, Math.random() * 2)
      return { f: f.frequency, v: v.gain }
    }
    this.wind = layer('bandpass', 420, 0.7)
    this.snow = layer('lowpass', 900, 0.4)
    this.edge = layer('bandpass', 2600, 0.6)
    this.steel = layer('bandpass', 3100, 9)
    this.next = ctx.currentTime + 0.3
    this.step = 0
    this.note = 7
  }

  toggle(on) {
    this.on = on
    if (this.ctx) this.out.gain.setTargetAtTime(on ? 0.9 : 0, this.ctx.currentTime, 0.05)
  }

  pause() { this.ctx?.suspend() }

  play(b, { rate = 1, gain = 1, pan = 0, at = 0, room = 0.2 } = {}) {
    if (!this.ctx || !this.on) return
    const ctx = this.ctx, src = ctx.createBufferSource(), v = ctx.createGain(), p = ctx.createStereoPanner?.()
    src.buffer = b; src.playbackRate.value = rate; v.gain.value = gain
    src.connect(v)
    const end = p ? v.connect(p) : v
    if (p) p.pan.value = pan
    end.connect(this.out)
    if (room) { const send = ctx.createGain(); send.gain.value = room; end.connect(send).connect(this.room) }
    src.start(at || ctx.currentTime)
  }

  /** Pluck a scale degree; 0 is the low D. */
  pluck(degree, gain, at, pan) {
    const scale = SCALES[this.zone], oct = Math.floor(degree / 5)
    const hz = BASE / 1.4983 * 2 ** ((scale[degree - oct * 5] + 12 * oct) / 12) * 1.4983 / 2
    let near = this.koto[0]
    for (const k of this.koto) if (Math.abs(Math.log2(k.hz / hz)) < Math.abs(Math.log2(near.hz / hz))) near = k
    this.play(near.b, { rate: hz / near.hz, gain, at, pan, room: 0.5 })
  }

  music() {
    const ctx = this.ctx
    if (ctx.currentTime > this.next + 1) this.next = ctx.currentTime + 0.05
    while (this.next < ctx.currentTime + 0.18) {
      const i = this.step % 16, bar = Math.floor(this.step / 16), beat = BEAT[this.zone]
      // Phrases breathe: two bars of melody, one sparse, one nearly empty.
      const busy = [0.62, 0.75, 0.42, 0.2][bar % 4] * this.lull
      if (i % 8 === 0) this.pluck(i === 0 ? 0 : [3, 2, 4, 3][bar % 4], 0.30 * this.lull + 0.05, this.next, -0.3)
      if (Math.random() < busy * (i % 2 ? 0.45 : 0.9)) {
        const leap = Math.random()
        this.note += leap < 0.42 ? 1 : leap < 0.84 ? -1 : leap < 0.92 ? 3 : -3
        if (this.note > 15 || this.note < 6) this.note = 10
        this.pluck(this.note, 0.20 + Math.random() * 0.12, this.next + Math.random() * 0.012, 0.25)
        if (Math.random() < 0.12) this.pluck(this.note + 2, 0.12, this.next + beat * 0.33, 0.3)
      }
      this.next += beat * (i % 2 ? 0.94 : 1.06)
      this.step++
    }
  }

  frame(h) {
    if (!this.ctx || this.ctx.state !== 'running') return
    const t = this.ctx.currentTime, go = Math.min(h.speed / 25, 1.2), on = h.air > 0 || h.grind > 0 ? 0 : 1, firm = h.groom, edge = Math.min(Math.abs(h.lean), 1)
    const set = (p, v) => p.setTargetAtTime(v, t, 0.06)
    set(this.wind.v, 0.05 + 0.30 * go * go + (h.air > 0 ? 0.10 : 0)); set(this.wind.f, 300 + 620 * go + (h.air > 0 ? 260 : 0))
    set(this.snow.v, on * (0.05 + 0.32 * go) * (1 - 0.45 * firm) * (h.tumble > 0 ? 1.6 : 1)); set(this.snow.f, 380 + 900 * go + 900 * edge)
    set(this.edge.v, on * go * edge * edge * (0.26 + 0.12 * firm)); set(this.edge.f, 1900 + 1500 * go)
    // Pressed snow is quiet under a flat board and rasps under an edge.
    set(this.steel.v, h.grind > 0 ? 0.55 : on * firm * go * edge * edge * 0.10); set(this.steel.f, h.grind > 0 ? 1500 + 900 * go : 4200)
    this.zone = h.zone
    this.lull = h.mode === 1 ? 0.75 + Math.min(h.flock, 12) * 0.03 : 0.5
    this.music()
  }

  event(code, a, b) {
    if (!this.ctx) return
    const r = 0.94 + Math.random() * 0.12
    switch (code) {
      case 1: this.play(this.thump, { rate: 1.9 * r, gain: 0.25 }); break
      case 2: if (a > 0.05) this.play(this.thump, { rate: 1.15 - 0.4 * a, gain: 0.25 + 0.75 * a }); break
      case 3: for (let i = 0; i < 5; i++) this.pluck(7 + i * 2, 0.26, this.ctx.currentTime + i * 0.055, 0.2 - i * 0.1); break
      case 4: this.play(this.chirp, { rate: 0.9 + 0.035 * a, gain: 0.30, pan: Math.random() - 0.5, room: 0.35 }); break
      // The koto climbs a step with every gate, and a bell rings each tenth.
      case 5: this.pluck(5 + (Math.abs(b) - 1) % 10, 0.3, this.ctx.currentTime, 0); if (b % 10 === 0) this.play(this.bell, { gain: 0.42, room: 0.7 }); break
      case 6: this.play(this.thump, { rate: 0.72, gain: 1 }); for (let i = 0; i < Math.min(a, 4); i++) this.play(this.chirp, { rate: 1.15 + i * 0.07, gain: 0.24, at: this.ctx.currentTime + 0.12 + i * 0.11, pan: i * 0.4 - 0.6 }); break
      case 7: this.play(this.thump, { rate: 1.5 * r, gain: 0.4 }); break
      case 11: this.play(this.yip, { gain: 0.3, room: 0.7 }); this.play(this.yip, { rate: 1.1, gain: 0.34, at: this.ctx.currentTime + 0.26, room: 0.7 }); break
      case 12: this.play(this.yip, { rate: 1.2, gain: 0.35, room: 0.6 }); this.play(this.bell, { rate: 1.5, gain: 0.35, room: 0.7 }); break
      case 15: this.play(this.bell, { rate: 1.9, gain: 0.22, room: 0.4 }); for (let i = 0; i < 4; i++) this.pluck(8 + i * 2, 0.24, this.ctx.currentTime + i * 0.05, 0.2); break
      // Each linked carve climbs the scale.
      case 16: this.pluck(6 + Math.min(a, 11), 0.30, this.ctx.currentTime, a % 2 ? 0.35 : -0.35); if (Math.abs(b) > 1.16) this.pluck(8 + Math.min(a, 11), 0.20, this.ctx.currentTime + 0.07, 0); break
      case 17: for (let i = 0; i < 3; i++) this.pluck(10 + (i % 2 ? 1 : 0) + i, 0.24, this.ctx.currentTime + i * 0.07, 0.1); break
      case 13: [9, 7, 5, 4, 0].forEach((n, i) => this.pluck(n, 0.3, this.ctx.currentTime + 0.5 + i * 0.24, 0)); break
    }
  }
}
