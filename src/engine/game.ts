// Runs the game on the page: loads the module, reads the thumbs, steps the ride and draws it, and tells React
// which screen to show.

import { Sound } from './audio'
import { NOWHERE, placed, type Boards, type Place } from './board'
import { EdgeLog, type Fall } from './edge'
import { Hud, type Result } from './hud'
import { Input, typing } from './input'
import wasmUrl from './japow.wasm?url'
import { drawLogo } from './logo'
import { RULES, type Mode } from './mode'
import { D, E, load, OVER, RIDING, TITLE, U, type Readout } from './module'
import { Online } from './online'
import { Pads } from './pads'
import { Recorder } from './recording'
import { dailySeed, readRecords, settle, today, writeRecords, type Ending, type Records } from './records'
import { LEVELS, Renderer } from './render'
import { RunHud } from './run-hud'

export type Screen = 'loading' | 'title' | 'riding' | 'paused' | 'over'

/** Where the last run stands on the leaderboard, and what to say instead when it cannot go there. */
export interface Rank {
  place: Place
  note: string
}

/** What the game needs from the page. While `app` has `data-held`, only its buttons start a run. */
export interface Host {
  app: HTMLElement
  view: HTMLCanvasElement
  logo: HTMLCanvasElement
  cover: HTMLElement
  onScreen: (screen: Screen) => void
  onResult: (result: Result | Fall | Ending) => void
  onRecords: (records: Records) => void
  onRank: (rank: Rank) => void
  onBoards: (boards: Boards) => void
  onSound: (on: boolean) => void
  onTrouble: (text: string) => void
}

/** What the page's buttons can do. */
export interface Controls {
  /** Ride again: the same daily mountain if that was the last one, or a new mountain. */
  ride: () => void
  /** Change between the daily mountain and new ones, and ride. */
  choose: (daily: boolean) => void
  pause: (on: boolean) => void
  toggleSound: () => void
  /** Put a name to the run that has just ended. */
  sign: Online['sign']
  /** Read the leaderboard again. Returns false if it could not be reached. */
  refresh: () => Promise<boolean>
}

const REFUSED = {
  old: 'Japow has a new version. Reload to get on the board',
  bad: 'This run could not be checked for the board',
  busy: 'Too many runs at once for the board',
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
export async function play(host: Host, mode: Mode, signal: AbortSignal): Promise<Controls | null> {
  const [game] = await Promise.all([fetchGame(), document.fonts.load('40px "Mochiy Pop One"').catch(() => [])])
  if (signal.aborted) return null
  const { view } = host,
    test = mode === 'play' || mode === 'old' ? null : new EdgeLog(mode)
  const renderer = new Renderer(view, game)
  const input = new Input(view, signal),
    old = mode === 'old' ? new Hud(signal) : null,
    now = old ? null : new RunHud(host.app, mode === 'play'),
    hud = (old ?? now)!,
    pads = new Pads(),
    sound = new Sound(game),
    governor = new Governor(renderer),
    online = mode === 'play' ? new Online(host.onBoards) : null,
    recorder = new Recorder()
  drawLogo(host.logo)

  let screen: Screen = 'loading',
    last = 0,
    paused = false,
    ended = false,
    wiping = false,
    next: (() => void) | null = null, // what to do behind the snow
    audible = true,
    shown = 0,
    runs = 0,
    records = readRecords(),
    day: string | null = null, // the daily mountain being ridden
    buzz = 0,
    slow = 0 // seconds of slow motion left
  host.onRecords(records)

  function show(next: Screen) {
    screen = next
    host.onScreen(next)
  }

  /** Start a fresh mountain. */
  function begin(how: number, seed = Math.floor(Math.random() * 1e9)) {
    recorder.reset()
    game.start(seed, how + RULES[mode].flag)
    for (let i = 0; i < 4000; i++) {
      const k = game.build(64)
      if (k === -2) break
      if (k >= 0) renderer.strip(k, game.stage)
    }
    renderer.freshTrail = true
    renderer.lastEye = null
    ended = false
    fresh()
  }

  /** Clear the readout for a new run. */
  function fresh() {
    runs++
    records = readRecords(records)
    old?.reset()
    now?.reset(records.far, !day ? records.best : records.day === day ? records.dayBest : 0)
    pads.reset(runs < 6 && records.runs < 8)
  }

  /** Hide the cut to a new run behind a face full of snow. */
  function whiteout(then: () => void) {
    // A tap that lands while the title is starting over still counts.
    next = then
    if (wiping) return
    wiping = true
    host.cover.toggleAttribute('data-on', true)
    setTimeout(() => {
      if (signal.aborted) return
      next?.()
      wiping = false
      governor.reset()
      requestAnimationFrame(() => {
        if (!wiping) host.cover.toggleAttribute('data-on', false)
      })
    }, 130)
  }

  function ride() {
    // The buttons take a moment to fade, and a second tap on one is not a second run.
    if (screen === 'riding') return
    sound.start()
    input.clear()
    // The name of the place gets in the way when runs last seconds, so later runs start without it.
    const go = () => {
      show('riding')
      test?.reset()
      if (old && runs < 5) old.place(game.hud.zone)
    }
    if (screen === 'title' && !day && game.dropIn()) {
      fresh()
      go()
    } else
      whiteout(() => {
        if (day) day = today() // it may have turned midnight
        // A ticket for the leaderboard names the mountain. Without one, any will do.
        const seed = online?.start(day)
        begin(RIDING, day ? dailySeed(day) : seed)
        go()
      })
  }

  function choose(daily: boolean) {
    if (screen === 'riding') return
    day = daily ? today() : null
    ride()
  }

  /** What the end screen says about the run, and keep its records. */
  function finish(h: Readout): Result | Fall | Ending {
    if (old) return old.result(h)
    if (test) return test.end(h)
    const run = settle(readRecords(records), {
      score: Math.floor(h.score),
      metres: Math.floor(h.metres),
      how: h.how,
      kmh: Math.round(h.fell * 3.6),
      flock: h.best,
      day,
    })
    records = run.records
    writeRecords(records)
    host.onRecords(records)
    if (online) void rank(online, run.ending.score)
    return run.ending
  }

  /** Find the run's place on the leaderboard: at once from the lists the page has, and then from the server. */
  async function rank(online: Online, score: number) {
    const mine = runs,
      { place, answer } = online.finish(recorder.moves, score, input.device)
    host.onRank({ place, note: '' })
    const said = await answer
    // By now the player may be on the next run.
    if (!said || runs !== mine || signal.aborted) return
    if (said.place)
      host.onRank({ place: said.place, note: placed(place) && !placed(said.place) ? 'Beaten to it!' : '' })
    else if (placed(place)) host.onRank({ place: NOWHERE, note: REFUSED[said.why] })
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
      // The ride gets exactly what the recording says, so that the server can ride it again.
      given = recorder.take(dt, c.steer, c.hold, c.flags),
      l = LEVELS[renderer.level]
    game.frame(given.dt, given.steer, c.hold, c.flags, renderer.aspect, l.far, l.detail)
    const h = game.hud
    for (const e of game.events) {
      const [code, a, b] = e
      hud.event(e)
      test?.event(e)
      sound.event(code, a, b)
      // A fall slows down for a moment, so that you see what went wrong.
      if (code === E.crash && !old) slow = 0.42
      // Safari has no vibration at all.
      if (!('vibrate' in navigator)) continue
      if (code === E.crash) navigator.vibrate([40, 30, 70])
      else if (code === E.land && a > 0.3) navigator.vibrate(18)
      else if (code === E.gate) navigator.vibrate(8)
      else if (code === E.skid) navigator.vibrate(30)
      else if (code === E.great) navigator.vibrate([20, 60, 20, 60, 60])
    }
    // An edge that is about to go can be felt as well as heard and seen. The buzz quickens as it gets worse.
    buzz -= dt
    if (h.wear > 0.55 && buzz <= 0 && h.mode === RIDING && 'vibrate' in navigator) {
      navigator.vibrate(9)
      buzz = 0.26 - 0.18 * h.wear
    }
    hud.frame(h, dt)
    pads.frame(input)
    if (h.mode === RIDING) test?.frame(h, dt)
    sound.frame(h)
    if (h.mode === OVER && h.clock > 0.75 && !ended) {
      ended = true
      shown = performance.now()
      host.onResult(finish(h))
      show('over')
    }
    // The title rides on for ever; send it back up before the mountain gets too steep to join.
    if (h.mode === TITLE && h.metres > 1500 && screen === 'title' && !wiping) whiteout(() => begin(TITLE))
  }

  function frame(now: number) {
    if (paused || signal.aborted) return
    requestAnimationFrame(frame)
    const ms = last ? now - last : 16.7
    last = now
    if (ms <= 0) return
    const real = Math.min(ms, 50) / 1000,
      dt = real * (1 - 0.7 * Math.min(slow / 0.25, 1))
    slow = Math.max(slow - real, 0)
    step(dt)
    renderer.draw(game, dt)
    governor.frame(ms)
  }

  // One touch anywhere and you are riding again. The short wait saves you from a thumb that was still jumping.
  const held = () => host.app.hasAttribute('data-held'),
    again = () => screen === 'over' && performance.now() - shown > 320 && !held()
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType === 'touch') host.app.toggleAttribute('data-touched', true)
      if (again() && !(e.target as Element).closest('button')) ride()
    },
    { signal },
  )
  // Lifting a finger counts as a tap to the browser, and touching down does not.
  window.addEventListener('pointerup', () => paused || sound.wake(), { signal })
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.repeat || typing(e)) return
      if (e.key === 'Escape' || e.key === 'p') pause(!paused)
      else if ((e.key === 'Enter' || e.key === ' ') && !(e.target instanceof HTMLButtonElement)) {
        if ((screen === 'title' && !held()) || again()) ride()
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
  signal.addEventListener(
    'abort',
    () => {
      sound.close()
      // Give the graphics back at once when the page has gone. A hot reload keeps the canvas, and needs them still.
      if (!view.isConnected) renderer.gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
    { once: true },
  )

  begin(TITLE)
  show('title')
  requestAnimationFrame(frame)

  // The checks in tools/browser drive the game through this.
  window.japow = { game, renderer, hud, sound, input, governor, begin, step, ride, pause, show, U, D }
  return {
    ride,
    choose,
    pause,
    toggleSound,
    sign: (name) => online?.sign(name) ?? Promise.resolve({ wrong: 'Not on this mountain' }),
    refresh: () => online?.refresh() ?? Promise.resolve(false),
  }
}

declare global {
  interface Window {
    japow?: Record<string, unknown>
    japowModule?: Promise<Response>
  }
}
