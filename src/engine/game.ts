// Runs the game on the page: loads the module, reads the thumbs, steps the ride and draws it, and tells React
// which screen to show.

import { Sound } from './audio'
import { edgeFlag, EdgeLog, edgeMode, scored, type Fall } from './edge'
import { Hud, type Result } from './hud'
import { Input } from './input'
import wasmUrl from './japow.wasm?url'
import { drawLogo } from './logo'
import { D, E, load, OVER, RIDING, TITLE, U } from './module'
import { LEVELS, Renderer } from './render'

export type Screen = 'loading' | 'title' | 'riding' | 'paused' | 'over'

/** What the game needs from the page. */
export interface Host {
  app: HTMLElement
  view: HTMLCanvasElement
  logo: HTMLCanvasElement
  cover: HTMLElement
  onScreen: (screen: Screen) => void
  onResult: (result: Result | Fall) => void
  onSound: (on: boolean) => void
  onTrouble: (text: string) => void
}

/** What the page's buttons can do. */
export interface Controls {
  ride: () => void
  pause: (on: boolean) => void
  toggleSound: () => void
}

/** Lowers detail when frames run long, and leaves it alone when lowering it does not help. */
class Governor {
  fixed = false
  private sum = 0
  private n = 0
  private skip = 45
  private before: number | null = null
  private readonly start = 0

  constructor(private readonly r: Renderer) {}

  reset() {
    this.sum = 0
    this.n = 0
    this.skip = 45
  }

  frame(ms: number) {
    if (this.fixed || ms > 200) return
    if (this.skip > 0) {
      this.skip--
      return
    }
    this.sum += ms
    if (++this.n < 50) return
    const mean = this.sum / this.n
    this.reset()
    if (mean < 17.6) {
      this.before = null
      return
    }
    if (this.before && this.r.level - this.start >= 2 && mean > this.before * 0.92) {
      // Low-power mode caps the display itself. Give the picture back and stop trying.
      this.r.level = this.start
      this.fixed = true
      this.r.resize()
      return
    }
    if (this.r.level >= LEVELS.length - 1) return
    this.before ??= mean
    this.r.level++
    this.r.resize()
  }
}

/** Load the module from the download that the page's head started, or from a new one. */
async function fetchGame() {
  const early = window.japowModule
  window.japowModule = undefined
  try {
    return await load(early ?? fetch(wasmUrl))
  } catch {
    // Streaming needs the right content type from the server. A whole file does not.
    return load(await (await fetch(wasmUrl)).arrayBuffer())
  }
}

/** Start the title ride. It runs until `signal` aborts. Returns null if that happened while it was loading. */
export async function play(host: Host, signal: AbortSignal): Promise<Controls | null> {
  const [game] = await Promise.all([fetchGame(), document.fonts.load('40px "Mochiy Pop One"').catch(() => [])])
  if (signal.aborted) return null
  const { view } = host,
    mode = edgeMode(),
    edge = mode && new EdgeLog(mode)
  host.app.toggleAttribute('data-lab', !!edge)
  host.app.toggleAttribute('data-course', scored(mode))
  host.app.toggleAttribute('data-jumps', mode === 'run')
  const renderer = new Renderer(view, game)
  const input = new Input(view, signal),
    hud = new Hud(signal, mode),
    sound = new Sound(game),
    governor = new Governor(renderer)
  drawLogo(host.logo)

  let screen: Screen = 'loading',
    last = 0,
    paused = false,
    ended = false,
    wiping = false,
    audible = true,
    shown = 0

  function show(next: Screen) {
    screen = next
    host.onScreen(next)
  }

  /** Start a fresh mountain. */
  function begin(how: number, seed = Math.floor(Math.random() * 1e9)) {
    game.start(seed, how + edgeFlag(mode))
    for (let i = 0; i < 4000; i++) {
      const k = game.build(64)
      if (k === -2) break
      if (k >= 0) renderer.strip(k, game.stage)
    }
    renderer.freshTrail = true
    renderer.lastEye = null
    ended = false
    hud.reset()
  }

  /** Hide the cut to a new run behind a face full of snow. */
  function whiteout(then: () => void) {
    if (wiping) return
    wiping = true
    host.cover.toggleAttribute('data-on', true)
    setTimeout(() => {
      if (signal.aborted) return
      then()
      governor.reset()
      requestAnimationFrame(() => {
        host.cover.toggleAttribute('data-on', false)
        wiping = false
      })
    }, 130)
  }

  function ride() {
    sound.start()
    input.clear()
    // The name of the place gets in the way when runs last seconds, so later runs start without it.
    const go = () => {
      show('riding')
      edge?.reset()
      if (hud.runs < 5 && !edge) hud.place(game.hud.zone)
    }
    if (screen === 'title' && game.dropIn()) {
      hud.reset()
      go()
    } else
      whiteout(() => {
        begin(RIDING)
        go()
      })
  }

  function pause(on: boolean) {
    if (on === paused || (on && screen !== 'riding')) return
    paused = on
    input.clear()
    show(on ? 'paused' : 'riding')
    if (on) sound.pause()
    else {
      sound.start()
      last = 0
      requestAnimationFrame(frame)
    }
  }

  function toggleSound() {
    audible = !audible
    host.onSound(audible)
    sound.toggle(audible)
    sound.start()
    if (paused) sound.pause()
  }

  function step(dt: number) {
    game.build(0)
    for (let i = 0; i < 2; i++) {
      const k = game.build(2)
      if (k === -2) break
      if (k >= 0) renderer.strip(k, game.stage)
    }
    input.air = game.hud.air > 0
    const c = input.take(dt),
      l = LEVELS[renderer.level]
    game.frame(dt, c.steer, c.hold, c.flags, renderer.aspect, l.far, l.detail)
    const h = game.hud
    for (const e of game.events) {
      const [code, a, b] = e
      hud.event(e)
      edge?.event(e)
      sound.event(code, a, b)
      // Safari has no vibration at all.
      if (!('vibrate' in navigator)) continue
      if (code === E.crash) navigator.vibrate([40, 30, 70])
      else if (code === E.land && a > 0.3) navigator.vibrate(18)
      else if (code === E.gate) navigator.vibrate(8)
      else if (code === E.skid) navigator.vibrate(30)
    }
    hud.frame(h, dt)
    hud.pads(input)
    if (h.mode === RIDING) edge?.frame(h, dt)
    sound.frame(h)
    if (h.mode === OVER && h.clock > 0.75 && !ended) {
      ended = true
      shown = performance.now()
      host.onResult(edge ? edge.end(h) : hud.result(h))
      show('over')
    }
    // The title rides on for ever; send it back up before the mountain gets too steep to join.
    if (h.mode === TITLE && h.metres > 1500 && screen === 'title') whiteout(() => begin(TITLE))
  }

  function frame(now: number) {
    if (paused || signal.aborted) return
    requestAnimationFrame(frame)
    const ms = last ? now - last : 16.7
    last = now
    if (ms <= 0) return
    const dt = Math.min(ms, 50) / 1000
    step(dt)
    renderer.draw(game, dt)
    governor.frame(ms)
  }

  // One touch anywhere and you are riding again. The short wait saves you from a thumb that was still jumping.
  const again = () => screen === 'over' && performance.now() - shown > 320
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType === 'touch') host.app.toggleAttribute('data-touched', true)
      if (again() && !(e.target as Element).closest('button')) ride()
    },
    { signal },
  )
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.repeat) return
      if (e.key === 'Escape' || e.key === 'p') pause(!paused)
      else if ((e.key === 'Enter' || e.key === ' ') && !(e.target instanceof HTMLButtonElement)) {
        if (screen === 'title' || again()) ride()
        else if (screen === 'paused') pause(false)
      }
    },
    { signal },
  )
  window.addEventListener('resize', () => renderer.resize(), { signal })
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) {
        pause(true)
        sound.pause()
      } else {
        last = 0
        governor.reset()
        if (!paused) void sound.ctx?.resume()
      }
    },
    { signal },
  )
  view.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault()
      paused = true
      host.onTrouble('The graphics were reset. Reload the page to keep riding.')
    },
    { signal },
  )
  signal.addEventListener('abort', () => sound.close(), { once: true })

  begin(TITLE)
  show('title')
  requestAnimationFrame(frame)

  // The checks in tools/browser drive the game through this.
  window.japow = { game, renderer, hud, sound, input, governor, begin, step, ride, pause, show, U, D }
  return { ride, pause: (on) => pause(on), toggleSound }
}

declare global {
  interface Window {
    japow?: Record<string, unknown>
    japowModule?: Promise<Response>
  }
}
