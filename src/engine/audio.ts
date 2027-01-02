// Plays the voices Blood synthesises, over wind and snow that follow the ride, with a koto that
// improvises in a scale chosen by the zone.

import { KOTO, CHIRP, BELL, THUMP, SNAP, HISS, YIP, LAYERS, SOUNDS, CUE, type Game } from './module'
const BASE = 146.83
// Leave room for the first attack before the compressor catches it.
const LEVEL = 0.68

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
  readonly snap: AudioBuffer
  readonly yip: AudioBuffer
  readonly mix: DynamicsCompressorNode
  readonly out: GainNode
  readonly room: ConvolverNode
  readonly wind: Layer
  readonly snow: Layer
  readonly edge: Layer
  readonly steel: Layer
  readonly chatter: Layer
  readonly scrub: Layer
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
    this.snap = voice(SNAP, 100, 0.16)
    this.yip = voice(YIP, 620, 0.24)
    const hiss = voice(HISS, 100, 2.5)

    this.out = ctx.createGain()
    this.out.gain.value = on ? LEVEL : 0
    const limit = ctx.createDynamicsCompressor()
    this.mix = limit
    limit.threshold.value = -12
    limit.ratio.value = 5
    limit.connect(this.out).connect(ctx.destination)
    // Valley reverb: the soft noise, decaying.
    const tail = g.reverb(hiss.getChannelData(0), rate)
    this.room = ctx.createConvolver()
    this.room.buffer = buffer(tail)
    const wet = ctx.createGain()
    wet.gain.value = 0.55
    this.room.connect(wet).connect(limit)

    const layer = (type: BiquadFilterType, hz: number, q: number, to: AudioNode = limit): Layer => {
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
    const side = ctx.createStereoPanner()
    side.connect(limit)
    this.edge = layer('bandpass', 2600, 0.6, side)
    this.steel = layer('bandpass', 3100, 9, side)
    this.scrub = layer('bandpass', 1600, 0.75, side)
    // The edge about to go: a scrape cut into bursts, faster as it gets worse.
    const cut = ctx.createGain(),
      beat = ctx.createOscillator(),
      depth = ctx.createGain()
    cut.gain.value = depth.gain.value = 0.5
    beat.type = 'square'
    beat.connect(depth).connect(cut.gain)
    beat.start()
    cut.connect(side)
    this.chatter = layer('bandpass', 1500, 1.1, cut)
    this.teeth = beat.frequency
    this.layers = [this.wind, this.snow, this.edge, this.steel, this.chatter].flatMap((l) => [l.v, l.f])
    this.layers.push(this.teeth, this.scrub.v, this.scrub.f, side.pan)
  }
}

export class Sound {
  private studio?: Studio
  private on = true
  private paused = false
  private readonly music: number
  private readonly out: number
  private list: Float64Array

  // A link straight onto the snow has no Drop in tap on this page.
  // Wait for the first touch or key before opening the audio device.
  constructor(
    private readonly game: Game,
    private requested = false,
  ) {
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
    this.requested = true
    this.paused = false
    if (this.ctx?.state === 'closed') this.studio = undefined
    if (!this.studio) {
      const Ctx = window.AudioContext ?? window.webkitAudioContext
      if (!Ctx) return
      let ctx: AudioContext
      try {
        ctx = new Ctx({ latencyHint: 'interactive' })
      } catch {
        // A busy device can refuse a context. The next tap can try again.
        return
      }
      ctx.addEventListener('statechange', () => this.claim())
      this.studio = new Studio(ctx, this.game, this.on)
      this.game.e.jp_listen(this.music, ctx.currentTime)
    }
    // An iPhone can leave even a new context waiting for this.
    this.resume()
  }

  resume() {
    this.paused = false
    this.claim()
    // A phone can refuse a wake during a call. Try again on the next tap.
    void this.ctx?.resume().catch(() => {})
  }

  /** Bring the sound back if the phone stopped it, or never let it start. Call it from a tap. */
  wake() {
    if (this.requested && !this.paused && this.on && this.ctx?.state !== 'running') this.start()
  }

  /**
   * An iPhone on silent mutes a page unless it asks to play like a music app. Ask once the sound runs, since a phone
   * asked any earlier stayed quiet. Asking also stops other apps' music, so let go of it when the game is muted.
   */
  private claim() {
    if (this.ctx?.state !== 'running') return
    try {
      if (navigator.audioSession) navigator.audioSession.type = this.on && !this.paused ? 'playback' : 'ambient'
    } catch {
      // The session policy is optional. The graph can still play.
    }
  }

  toggle(on: boolean) {
    this.on = on
    this.claim()
    const s = this.studio
    s?.out.gain.setTargetAtTime(on ? LEVEL : 0, s.ctx.currentTime, 0.05)
  }

  pause() {
    this.paused = true
    this.claim()
    void this.ctx?.suspend().catch(() => {})
  }

  /** Give the sound hardware back for good. */
  close() {
    this.requested = false
    this.paused = true
    this.claim()
    void this.ctx?.close().catch(() => {})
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
    end.connect(s.mix)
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
        const sample =
          voice === CHIRP
            ? s.chirp
            : voice === BELL
              ? s.bell
              : voice === THUMP
                ? s.thump
                : voice === SNAP
                  ? s.snap
                  : s.yip
        this.play(s, sample, play)
      }
    }
  }

  frame() {
    const s = this.studio
    if (this.paused || s?.ctx.state !== 'running') return
    const time = s.ctx.currentTime,
      { e } = this.game,
      { music, out, cues } = this,
      count = this.game.mix(music, time, out)
    // Let the edge clear the snow within a few frames of takeoff.
    for (let i = 0; i < LAYERS; i++) s.layers[i].setTargetAtTime(cues[i], time, i < 2 ? 0.06 : 0.018)
    this.playList(s, count)
    while (e.jp_next_beat(music) < time + 0.18)
      this.playList(
        s,
        e.jp_beat(music, out, SOUNDS, Math.random(), Math.random(), Math.random(), Math.random(), Math.random()),
      )
  }

  event(code: number, a: number, b: number) {
    const s = this.studio
    if (!this.on || this.paused || s?.ctx.state !== 'running') return
    this.playList(
      s,
      this.game.e.jp_cues(this.music, code, a, b, s.ctx.currentTime, Math.random(), Math.random(), this.out, SOUNDS),
    )
  }
}
