// Plays the voices Blood synthesises, over wind and snow that follow the ride, with a koto that
// improvises in a scale chosen by the zone.

import { KOTO, CHIRP, BELL, THUMP, HISS, YIP, LAYERS, SOUNDS, CUE, type Game } from './module'
const BASE = 146.83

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
  readonly layers: AudioParam[]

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
    this.layers = [this.wind, this.snow, this.edge, this.steel, this.chatter].flatMap((l) => [l.v, l.f])
    this.layers.push(this.teeth)
  }
}

export class Sound {
  private studio?: Studio
  private on = true
  private readonly music: number
  private readonly out: number
  private list: Float64Array

  constructor(private readonly game: Game) {
    this.music = game.reserve(game.e.jp_music_size())
    this.out = game.reserve(SOUNDS * 8)
    this.list = new Float64Array(game.e.memory.buffer, this.out, SOUNDS)
  }

  private get cues() {
    const { buffer } = this.game.e.memory
    if (this.list.buffer !== buffer) this.list = new Float64Array(buffer, this.out, SOUNDS)
    return this.list
  }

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
      this.game.e.jp_listen(this.music, ctx.currentTime)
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

  /** Blood sends a frequency for a string. Pick the closest sample the browser has. */
  private playList(s: Studio, count: number) {
    const list = this.cues
    for (let i = 0; i < count; i++) {
      const o = LAYERS + i * CUE,
        voice = list[o],
        rate = list[o + 1],
        play = { rate, gain: list[o + 2], at: list[o + 3], pan: list[o + 4], room: list[o + 5] }
      if (voice === KOTO) {
        let near = s.koto[0]
        for (const k of s.koto) if (Math.abs(Math.log2(k.hz / rate)) < Math.abs(Math.log2(near.hz / rate))) near = k
        play.rate = rate / near.hz
        this.play(s, near.b, play)
      } else {
        const sample = voice === CHIRP ? s.chirp : voice === BELL ? s.bell : voice === THUMP ? s.thump : s.yip
        this.play(s, sample, play)
      }
    }
  }

  frame() {
    const s = this.studio
    if (s?.ctx.state !== 'running') return
    const time = s.ctx.currentTime,
      { e, uni } = this.game,
      { music, out, cues } = this,
      count = e.jp_layers(music, uni.byteOffset, uni.length, time, out, SOUNDS)
    for (let i = 0; i < LAYERS; i++) s.layers[i].setTargetAtTime(cues[i], time, 0.06)
    this.playList(s, count)
    while (e.jp_next_beat(music) < time + 0.18)
      this.playList(
        s,
        e.jp_beat(music, out, SOUNDS, Math.random(), Math.random(), Math.random(), Math.random(), Math.random()),
      )
  }

  event(code: number, a: number, b: number) {
    const s = this.studio
    if (!s) return
    this.playList(
      s,
      this.game.e.jp_cues(this.music, code, a, b, s.ctx.currentTime, Math.random(), Math.random(), this.out, SOUNDS),
    )
  }
}
