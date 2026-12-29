// Plays the voices Blood synthesises, over wind and snow that follow the ride, with a koto that
// improvises in a scale chosen by the zone.

import { E, type Game, type Readout } from './module'

const KOTO = 0,
  CHIRP = 1,
  BELL = 2,
  THUMP = 3,
  HISS = 4,
  YIP = 5
// Semitones from D. Bright "yo" by day, "in" for storm and dusk, and something between by night.
const SCALES = [
  [0, 2, 5, 7, 9],
  [0, 2, 4, 7, 9],
  [0, 1, 5, 7, 8],
  [0, 2, 3, 7, 8],
  [0, 3, 5, 7, 10],
  [0, 2, 4, 7, 9],
  [0, 2, 5, 7, 9],
  [0, 1, 5, 7, 10],
  [0, 3, 5, 7, 10],
]
const BASE = 146.83
const BEAT = [0.34, 0.36, 0.42, 0.38, 0.44, 0.27, 0.32, 0.46, 0.33]

interface Layer {
  f: AudioParam
  v: AudioParam
}
interface Play {
  rate?: number
  gain?: number
  pan?: number
  at?: number
  room?: number
}

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext
  }
  interface Navigator {
    audioSession?: { type: string } // Safari only
  }
}

/** Everything that exists once the browser lets sound start. */
class Studio {
  readonly koto: { hz: number; b: AudioBuffer }[]
  readonly chirp: AudioBuffer
  readonly bell: AudioBuffer
  readonly thump: AudioBuffer
  readonly yip: AudioBuffer
  readonly out: GainNode
  readonly room: ConvolverNode
  readonly wind: Layer
  readonly snow: Layer
  readonly edge: Layer
  readonly steel: Layer
  readonly chatter: Layer
  readonly teeth: AudioParam
  next: number
  step = 0
  note = 7

  constructor(
    readonly ctx: AudioContext,
    g: Game,
    on: boolean,
  ) {
    const rate = ctx.sampleRate
    const buffer = (data: Float32Array<ArrayBuffer>) => {
      const b = ctx.createBuffer(1, data.length, rate)
      b.copyToChannel(data, 0)
      return b
    }
    const voice = (kind: number, hz: number, seconds: number) => buffer(g.voice(kind, hz, rate, seconds))
    this.koto = [0, 7, 14, 21].map((n) => ({
      hz: BASE * 2 ** ((n - 7) / 12),
      b: voice(KOTO, BASE * 2 ** ((n - 7) / 12), 2.6),
    }))
    this.chirp = voice(CHIRP, 3300, 0.3)
    this.bell = voice(BELL, 587.33, 2.6)
    this.thump = voice(THUMP, 100, 0.8)
    this.yip = voice(YIP, 620, 0.24)
    const hiss = voice(HISS, 100, 2.5)

    this.out = ctx.createGain()
    this.out.gain.value = on ? 0.9 : 0
    const limit = ctx.createDynamicsCompressor()
    limit.threshold.value = -12
    limit.ratio.value = 5
    this.out.connect(limit).connect(ctx.destination)
    // Valley reverb: the soft noise, decaying.
    const tail = Float32Array.from(
      { length: Math.floor(rate * 2.2) },
      (_, i) => hiss.getChannelData(0)[i] * Math.exp((-i / rate) * 2.6),
    )
    this.room = ctx.createConvolver()
    this.room.buffer = buffer(tail)
    const wet = ctx.createGain()
    wet.gain.value = 0.55
    this.room.connect(wet).connect(this.out)

    const layer = (type: BiquadFilterType, hz: number, q: number, to: AudioNode = this.out): Layer => {
      const src = ctx.createBufferSource(),
        f = ctx.createBiquadFilter(),
        v = ctx.createGain()
      src.buffer = hiss
      src.loop = true
      f.type = type
      f.frequency.value = hz
      f.Q.value = q
      v.gain.value = 0
      src.connect(f).connect(v).connect(to)
      src.start(0, Math.random() * 2)
      return { f: f.frequency, v: v.gain }
    }
    this.wind = layer('bandpass', 420, 0.7)
    this.snow = layer('lowpass', 900, 0.4)
    this.edge = layer('bandpass', 2600, 0.6)
    this.steel = layer('bandpass', 3100, 9)
    // The edge about to go: a scrape cut into bursts, faster as it gets worse.
    const cut = ctx.createGain(),
      beat = ctx.createOscillator(),
      depth = ctx.createGain()
    cut.gain.value = depth.gain.value = 0.5
    beat.type = 'square'
    beat.connect(depth).connect(cut.gain)
    beat.start()
    cut.connect(this.out)
    this.chatter = layer('bandpass', 1500, 1.1, cut)
    this.teeth = beat.frequency
    this.next = ctx.currentTime + 0.3
  }
}

export class Sound {
  private studio?: Studio
  private on = true
  private zone = 0
  private lull = 1
  private birds = 0

  constructor(private readonly game: Game) {}

  get ctx() {
    return this.studio?.ctx
  }

  /** Browsers only allow sound after a tap, so this runs from the first one. */
  start() {
    if (!this.studio) {
      const Ctx = window.AudioContext ?? window.webkitAudioContext
      if (!Ctx) return
      const ctx = new Ctx({ latencyHint: 'interactive' })
      ctx.addEventListener('statechange', () => this.claim())
      this.studio = new Studio(ctx, this.game, this.on)
    }
    // An iPhone can leave even a new context waiting for this.
    this.resume()
  }

  resume() {
    const ctx = this.ctx
    // Leaving the mountain can close the context while the browser is still waking it up.
    void ctx?.resume().catch((error) => {
      if (ctx.state !== 'closed') throw error
    })
  }

  /** Bring the sound back if the phone stopped it, or never let it start. Call it from a tap. */
  wake() {
    if (this.studio && this.studio.ctx.state !== 'running') this.start()
  }

  /**
   * An iPhone on silent mutes a page unless it asks to play like a music app. Ask once the sound runs, since a phone
   * asked any earlier stayed quiet. Asking also stops other apps' music, so let go of it when the game is muted.
   */
  private claim() {
    if (navigator.audioSession && this.studio?.ctx.state === 'running')
      navigator.audioSession.type = this.on ? 'playback' : 'ambient'
  }

  toggle(on: boolean) {
    this.on = on
    this.claim()
    const s = this.studio
    s?.out.gain.setTargetAtTime(on ? 0.9 : 0, s.ctx.currentTime, 0.05)
  }

  pause() {
    void this.studio?.ctx.suspend()
  }

  /** Give the sound hardware back for good. */
  close() {
    void this.studio?.ctx.close()
    this.studio = undefined
  }

  private play(s: Studio, b: AudioBuffer, { rate = 1, gain = 1, pan = 0, at = 0, room = 0.2 }: Play = {}) {
    if (!this.on) return
    const ctx = s.ctx,
      src = ctx.createBufferSource(),
      v = ctx.createGain(),
      p = ctx.createStereoPanner()
    src.buffer = b
    src.playbackRate.value = rate
    v.gain.value = gain
    p.pan.value = pan
    const end = src.connect(v).connect(p)
    end.connect(s.out)
    if (room) {
      const send = ctx.createGain()
      send.gain.value = room
      end.connect(send).connect(s.room)
    }
    src.start(at || ctx.currentTime)
  }

  /** Pluck a scale degree; 0 is the low D. */
  private pluck(s: Studio, degree: number, gain: number, at: number, pan: number) {
    const scale = SCALES[this.zone],
      oct = Math.floor(degree / 5)
    const hz = ((BASE / 1.4983) * 2 ** ((scale[degree - oct * 5] + 12 * oct) / 12) * 1.4983) / 2
    let near = s.koto[0]
    for (const k of s.koto) if (Math.abs(Math.log2(k.hz / hz)) < Math.abs(Math.log2(near.hz / hz))) near = k
    this.play(s, near.b, { rate: hz / near.hz, gain, at, pan, room: 0.5 })
  }

  private music(s: Studio) {
    const ctx = s.ctx
    if (ctx.currentTime > s.next + 1) s.next = ctx.currentTime + 0.05
    while (s.next < ctx.currentTime + 0.18) {
      const i = s.step % 16,
        bar = Math.floor(s.step / 16),
        beat = BEAT[this.zone]
      // Phrases breathe: two bars of melody, one sparse, one nearly empty.
      const busy = [0.62, 0.75, 0.42, 0.2][bar % 4] * this.lull
      if (i % 8 === 0) this.pluck(s, i === 0 ? 0 : [3, 2, 4, 3][bar % 4], 0.3 * this.lull + 0.05, s.next, -0.3)
      if (Math.random() < busy * (i % 2 ? 0.45 : 0.9)) {
        const leap = Math.random()
        s.note += leap < 0.42 ? 1 : leap < 0.84 ? -1 : leap < 0.92 ? 3 : -3
        if (s.note > 15 || s.note < 6) s.note = 10
        this.pluck(s, s.note, 0.2 + Math.random() * 0.12, s.next + Math.random() * 0.012, 0.25)
        if (Math.random() < 0.12) this.pluck(s, s.note + 2, 0.12, s.next + beat * 0.33, 0.3)
      }
      s.next += beat * (i % 2 ? 0.94 : 1.06)
      s.step++
    }
  }

  frame(h: Readout) {
    const s = this.studio
    if (s?.ctx.state !== 'running') return
    const t = s.ctx.currentTime,
      go = Math.min(h.speed / 25, 1.2),
      on = h.air > 0 || h.grind > 0 ? 0 : 1,
      firm = h.groom,
      edge = Math.min(Math.abs(h.lean), 1)
    const set = (p: AudioParam, v: number) => p.setTargetAtTime(v, t, 0.06)
    set(s.wind.v, 0.05 + 0.3 * go * go + (h.air > 0 ? 0.1 : 0))
    set(s.wind.f, 300 + 620 * go + (h.air > 0 ? 260 : 0))
    set(s.snow.v, on * (0.05 + 0.32 * go) * (1 - 0.45 * firm) * (h.tumble > 0 ? 1.6 : 1))
    set(s.snow.f, 380 + 900 * go + 900 * edge)
    set(s.edge.v, on * go * edge * edge * (0.26 + 0.12 * firm))
    set(s.edge.f, 1900 + 1500 * go)
    // Pressed snow is quiet under a flat board and rasps under an edge.
    set(s.steel.v, h.grind > 0 ? 0.55 : on * firm * go * edge * edge * 0.1)
    set(s.steel.f, h.grind > 0 ? 1500 + 900 * go : 4200)
    // On the greybox mountain a worn edge chatters, then a skid roars. `wear` is 0 everywhere else.
    set(s.chatter.v, on * Math.max(h.wear * h.wear * 0.75, h.loose * 1.1))
    set(s.chatter.f, 1700 - 900 * h.loose)
    set(s.teeth, 13 + 15 * h.wear)
    // Birds call as a skid scares them off, lower than when they came.
    if (h.mode === 1)
      for (let i = 0; i < Math.min(this.birds - h.flock, 4); i++)
        this.play(s, s.chirp, { rate: 0.8 - i * 0.05, gain: 0.2, at: t + 0.06 + i * 0.09, pan: i * 0.4 - 0.6 })
    this.birds = h.flock
    this.zone = h.zone
    this.lull = h.mode === 1 ? 0.75 + Math.min(h.flock, 12) * 0.03 : 0.5
    this.music(s)
  }

  event(code: number, a: number, b: number) {
    const s = this.studio
    if (!s) return
    const now = s.ctx.currentTime,
      r = 0.94 + Math.random() * 0.12
    switch (code) {
      case E.pop:
        this.play(s, s.thump, { rate: 1.9 * r, gain: 0.25 })
        break
      case E.land:
        if (a > 0.05) this.play(s, s.thump, { rate: 1.15 - 0.4 * a, gain: 0.25 + 0.75 * a })
        break
      case E.trick:
        for (let i = 0; i < 5; i++) this.pluck(s, 7 + i * 2, 0.26, now + i * 0.055, 0.2 - i * 0.1)
        break
      case E.bird:
        this.play(s, s.chirp, { rate: 0.9 + 0.035 * a, gain: 0.3, pan: Math.random() - 0.5, room: 0.35 })
        break
      // The koto climbs a step with every gate, and a bell rings each tenth.
      case E.gate:
        this.pluck(s, 5 + ((Math.abs(b) - 1) % 10), 0.3, now, 0)
        if (b % 10 === 0) this.play(s, s.bell, { gain: 0.42, room: 0.7 })
        break
      case E.crash:
        this.play(s, s.thump, { rate: 0.72, gain: 1 })
        for (let i = 0; i < Math.min(a, 4); i++)
          this.play(s, s.chirp, { rate: 1.15 + i * 0.07, gain: 0.24, at: now + 0.12 + i * 0.11, pan: i * 0.4 - 0.6 })
        break
      case E.brush:
        this.play(s, s.thump, { rate: 1.5 * r, gain: 0.4 })
        break
      case E.foxIn:
        this.play(s, s.yip, { gain: 0.3, room: 0.7 })
        this.play(s, s.yip, { rate: 1.1, gain: 0.34, at: now + 0.26, room: 0.7 })
        break
      case E.foxJoy:
        this.play(s, s.yip, { rate: 1.2, gain: 0.35, room: 0.6 })
        this.play(s, s.bell, { rate: 1.5, gain: 0.35, room: 0.7 })
        break
      case E.slide:
        this.play(s, s.bell, { rate: 1.9, gain: 0.22, room: 0.4 })
        for (let i = 0; i < 4; i++) this.pluck(s, 8 + i * 2, 0.24, now + i * 0.05, 0.2)
        break
      // Each linked carve climbs the scale.
      case E.carve:
        this.pluck(s, 6 + Math.min(a, 11), 0.3, now, a % 2 ? 0.35 : -0.35)
        if (Math.abs(b) > 1.16) this.pluck(s, 8 + Math.min(a, 11), 0.2, now + 0.07, 0)
        break
      case E.butter:
        for (let i = 0; i < 3; i++) this.pluck(s, 10 + (i % 2 ? 1 : 0) + i, 0.24, now + i * 0.07, 0.1)
        break
      case E.skid:
        this.play(s, s.thump, { rate: 1.3 * r, gain: 0.4 })
        break
      case E.save:
        this.pluck(s, 7, 0.32, now, -0.2)
        this.pluck(s, 12, 0.32, now + 0.09, 0.2)
        break
      // The one moment every run is aimed at.
      case E.great:
        for (let i = 0; i < 3; i++)
          this.play(s, s.bell, { rate: [1, 1.5, 2][i], gain: 0.5 - i * 0.1, at: now + i * 0.22, room: 0.9 })
        for (let i = 0; i < 8; i++) this.pluck(s, 5 + i, 0.3, now + 0.1 + i * 0.07, i * 0.12 - 0.4)
        break
      case E.fin:
        ;[9, 7, 5, 4, 0].forEach((n, i) => this.pluck(s, n, 0.3, now + 0.5 + i * 0.24, 0))
        break
    }
  }
}
