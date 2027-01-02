// Runs the game on the page: loads the module, reads the thumbs, steps the ride and draws it, and tells React
// which screen to show.

import { Sound } from './audio'
import { Vibration } from './vibration'
import { NOWHERE, placed, type Boards, type Place } from './board'
import { counter } from './counter'
import { EdgeLog, type Fall } from './edge'
import { anywhere, type Choice } from './fox-book'
import type { FoxRide, Menu, solo } from './fox-run'
import { FrameMeter, type FrameReport } from './frame-meter'
import { find, Hud, type Result } from './hud'
import { Input } from './input'
import wasmUrl from './japow.wasm?url'
import { drawLogo } from './logo'
import { reserved } from './menu'
import type { Minimap, Size } from './minimap'
import { equipment, OPENINGS, RULES, type Setup, type Mode } from './mode'
import { CAN, SCREEN, D, E, FALL, type Game, open, RIDING, TITLE, U, type Readout } from './module'
import { Online } from './online'
import type { Overview } from './overview'
import type { Start } from './resort'
import { Pads } from './pads'
import { pass } from './pass'
import { Recorder } from './recording'
import { dailySeed, NOTHING, readRecords, settle, today, writeRecords, type Ending, type Records } from './records'
import type { Note } from './live'
import { Renderer } from './render'
import { RunHud } from './run-hud'
import type { Friends } from './friends'
import type { Together } from './together'

export type Screen = keyof typeof SCREEN

/** The same start after a fall or a pause, even on another day. */
const PRACTICE_SEED = 4242

export interface Attempt {
  practice: true
  rail: boolean
  metres: number
  how: number
  kmh: number
  saves: number
  skids: number
}

export type Outcome = Result | Fall | Ending | Attempt

/** Where the last run stands on the leaderboard, and what to say instead when it cannot go there. */
export interface Rank {
  place: Place
  note: string
}

/** What the game needs from the page. While `app` has `data-held`, only its buttons start a run. */
export interface Host {
  friends?: Friends
  app: HTMLElement
  view: HTMLCanvasElement
  logo: HTMLCanvasElement
  cover: HTMLElement
  onScreen: (screen: Screen) => void
  onResult: (result: Outcome) => void
  onRecords: (records: Records) => void
  onRank: (rank: Rank) => void
  onBoards: (boards: Boards) => void
  onSound: (on: boolean) => void
  onVibration: (on: boolean | null) => void
  onFps: (on: boolean) => void
  onMinimap: (size: Size) => void
  /** How much of a real mountain has arrived, from 0 to 1. */
  onPart: (share: number) => void
  /** Something about the others on a resort that the player should know. */
  onNote: (note: Note) => void
  onFox: (ride: FoxRide) => void
  onLines: (menu: Menu | 'landing') => void
  onTrouble: (text: string) => void
}

/** What the page's buttons can do. */
export interface Controls {
  /** Ride again: the same daily mountain if that was the last one, or a new mountain. */
  ride: () => void
  ghost: () => void
  retry: () => void
  lines: (open: boolean) => void
  select: (index: number) => void
  follow: (ghost: boolean) => void
  /** Change the first line in practice. */
  opening: (index: number) => void
  fit: (setup: Setup) => void
  /** Change between the daily mountain and new ones, and ride. */
  choose: (daily: boolean) => void
  /** Leave the run and go back to the title. */
  home: () => void
  pause: (on: boolean) => void
  toggleFps: () => void
  report: () => FrameReport | null
  toggleSound: () => void
  toggleVibration: () => void
  /** Leave out the rest of a ride on a chairlift. */
  skipLift: () => void
  /** See a real mountain from above, or fly back to the ride. */
  above: (on: boolean) => void
  /** The player has changed the name that the others see. */
  rename: () => void
  /** Show the small map at the next size, or turn it off after the last one. */
  resizeMinimap: () => void
  /** Put a name to the run that has just ended. */
  sign: Online['sign']
  /** Read the leaderboard again. Returns false if it could not be reached. */
  refresh: () => Promise<boolean>
}

const REFUSED = {
  old: 'Japow has a new version. Reload to get on the board',
  bad: 'This run could not be checked for the board',
  busy: 'Too many runs at once for the board',
  pass: 'Your browser could not be checked for the board',
}

/** Lowers detail when frames run long, and leaves it alone when lowering it does not help. */
class Governor {
  fixed = false
  readonly timing: number

  constructor(
    private readonly r: Renderer,
    private readonly game: Game,
  ) {
    this.timing = game.reserve(game.e.jp_timing_size())
    this.reset()
  }

  reset() {
    this.game.e.jp_settle(this.timing)
  }

  frame(ms: number) {
    if (this.fixed) return
    const level = this.game.e.jp_level(this.timing, ms, this.r.level)
    if (level === this.r.level) return
    this.r.level = level
    this.r.resize()
  }
}

/** Share the compiled code between visits. Each ride still gets its own memory. */
let compiled: Promise<WebAssembly.Module> | undefined
async function download() {
  const early = window.japowModule
  window.japowModule = undefined
  try {
    return await WebAssembly.compileStreaming(early ?? fetch(wasmUrl))
  } catch {
    // Streaming needs the right content type from the server. A whole file does not.
    return WebAssembly.compile(await (await fetch(wasmUrl)).arrayBuffer())
  }
}

async function fetchGame(signal: AbortSignal) {
  if (!compiled) {
    compiled = download()
    // Let the next visit retry a failed download.
    compiled.catch(() => (compiled = undefined))
  }
  const module = await compiled
  return signal.aborted ? null : open(module)
}

/** Start the title ride. It runs until `signal` aborts. The resort names the map to ride. */
export async function play(host: Host, mode: Mode, resort: string, signal: AbortSignal): Promise<Controls | null> {
  const [opened] = await Promise.all([fetchGame(signal), document.fonts.load('40px "Mochiy Pop One"').catch(() => [])])
  if (!opened || signal.aborted) return null
  const game = opened,
    { view, friends } = host,
    practice = mode === 'practice',
    followFox = mode === 'fox' || mode === 'friends',
    mountain = mode === 'resort' || followFox,
    test = practice || mode === 'play' || mode === 'old' || mountain ? null : new EdgeLog(game, mode)
  const renderer = new Renderer(view, game, mountain)
  // The host can switch mountains before the first map arrives. A hot reload keeps the canvas.
  signal.addEventListener(
    'abort',
    () => {
      if (!view.isConnected) renderer.gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
    { once: true },
  )
  let overview: Overview | null = null,
    minimap: Minimap | null = null,
    together: Together | null = null,
    fox: ReturnType<typeof solo> | null = null,
    menu: Menu | null = null,
    chart: typeof import('./fox-map') | null = null,
    counted = false,
    lost = false,
    restore: (() => void) | null = null
  if (mountain) {
    // Only this mode needs the map and what draws it, so nobody else downloads them.
    const [{ Hill }, { fetchResort, liftData }, over, { Minimap }, live, run, marks, atlas] = await Promise.all([
      import('./hill'),
      import('./resort'),
      friends ? null : import('./overview'),
      import('./minimap'),
      mode === 'resort' || friends ? import('./together') : null,
      followFox ? import('./fox-run') : null,
      followFox ? import('./fox-tracks') : null,
      mode === 'fox' ? import('./fox-map') : null,
    ])
    const [map, visit] = await Promise.all([
      fetchResort(resort, signal, host.onPart),
      run?.visit(resort, signal, friends?.draw),
    ])
    if (signal.aborted) return null
    game.loadHill(map, liftData)
    renderer.hill = new Hill(renderer, map, game)
    const top = over
      ? new over.Overview(view, game, map, find('names'), (from) => (from ? drop(from) : above(false)))
      : null
    overview = top
    minimap = new Minimap(find('minimap') as HTMLCanvasElement, map)
    const connect = (hill: InstanceType<typeof Hill>) => {
      if (!live) return
      together?.stop()
      const tags = find('tags')
      tags.replaceChildren()
      together = new live.Together(resort, game, map, renderer, hill, top, tags, host.onNote, friends)
    }
    connect(renderer.hill)
    if (run && marks && visit) {
      chart = atlas
      const ride = run.solo(resort, map, visit)
      fox = ride
      renderer.tracks = marks.tracks(renderer, game, ride)
      renderer.ghost = ride.best.ghost
      restore = () => {
        renderer.prepare()
        renderer.hill = new Hill(renderer, map, game, renderer.hill?.scenery)
        connect(renderer.hill)
        renderer.tracks = marks.tracks(renderer, game, ride)
      }
    }
  }
  let { hill } = renderer
  const summit = friends?.choice ?? fox?.arrival(location.search, location.hash)
  if (summit && summit.line.resort !== resort) {
    location.replace('/' + summit.line.resort + '?fox=daily')
    return null
  }
  const input = new Input(view, signal, game),
    old = mode === 'old' ? new Hud(game, signal) : null,
    now = old ? null : new RunHud(game, host.app, mode === 'play', !!fox),
    hud = (old ?? now)!,
    pads = new Pads(),
    sound = new Sound(game, !!summit),
    motor = new Vibration(
      typeof navigator.vibrate === 'function' ? (p) => navigator.vibrate(p) : undefined,
      host.onVibration,
    ),
    governor = new Governor(renderer, game),
    timing = governor.timing,
    online = mode === 'play' ? new Online(game, host.onBoards) : null,
    daily = summit?.day ? new Online(game, host.onBoards, summit.day) : null,
    session = game.reserve(game.e.jp_session_size()),
    recorder = new Recorder(game)
  drawLogo(host.logo)

  let startFlag = 0,
    kit = 0,
    rail = false,
    actions = 0,
    screen: Screen = 'loading',
    last = 0,
    paused = false,
    wiping = false,
    next: (() => void) | null = null, // what to do behind the snow
    audible = true,
    hints = 0,
    runs = 0,
    records = practice ? NOTHING : readRecords(),
    day: string | null = null // the daily mountain being ridden
  host.onRecords(records)
  host.onMinimap(minimap?.size ?? null)

  let meter: FrameMeter | undefined

  function toggleFps() {
    if (!practice) return
    meter = meter ? undefined : new FrameMeter()
    host.onFps(!!meter)
  }
  if (practice && new URLSearchParams(location.search).has('dev')) toggleFps()

  const onChair = () => !!hill && game.canSkip()

  function show(next: Screen) {
    screen = next
    input.active = next === 'riding'
    if (!input.active) input.clear()
    // Leave Space and Enter to the new screen.
    if ((input.active || next === 'above' || next === 'count') && document.activeElement instanceof HTMLElement)
      document.activeElement.blur()
    actions = game.e.jp_actions(SCREEN[next], Number(!!hill), Number(!!fox))
    host.onScreen(next)
    friends?.riding(next === 'riding' || next === 'paused')
    if (next === 'riding')
      counter.start(fox && game.way.on ? (fox.current?.day ? 'daily' : 'new') : hill ? '' : day ? 'daily' : 'new')
    else {
      counter.ready()
      // By the end of the run it has to be there. The check takes a moment, and this is where the phone has one.
      if (online) void pass.get()
    }
  }

  /** Start a fresh mountain. */
  function begin(
    how: number,
    seed = Math.floor(Math.random() * 1e9),
    replay = false,
    selected?: Choice,
    retry = false,
  ) {
    if (meter) meter = new FrameMeter()
    recorder.reset()
    // A retry can leave the old airborne picture on screen for a frame.
    input.air = false
    rail = false
    if (hill) {
      if (fox && (how === RIDING || selected)) {
        const { start, line, birds, finish, jumps, splits } = fox.start(
          !selected && (retry || replay || (screen === 'paused' && game.way.on)),
          replay,
          selected,
        )
        game.startHill(start.x, start.z, start.dir)
        const date = fox.current?.day
        if (!game.foxRun(line, birds, finish, jumps, splits, !!date)) throw Error('Could not start the fox run')
        if (date && daily) {
          host.onRank({ place: NOWHERE, note: '' })
          daily.start(date)
          void pass.get()
        }
        counted = false
        host.onFox(fox.status())
      } else game.startHill()
      hill.scenery.reset()
    } else {
      const flags = how + RULES[mode].flag + startFlag + kit
      game.start(practice ? PRACTICE_SEED : seed, flags)
      if (practice) renderer.equip(flags)
      for (;;) {
        const k = game.prepare(true)
        if (k === -2) break
        if (k >= 0) renderer.strip(k, game.stage)
      }
    }
    renderer.freshTrail = true
    renderer.freshEye = true
    fresh()
  }

  /** Clear the readout for a new run. */
  function fresh() {
    motor.stop()
    runs = game.e.jp_fresh(session)
    if (!practice) records = readRecords(records)
    old?.reset()
    now?.reset(
      records.far,
      fox ? 0 : game.e.jp_target(records.best, records.dayBest, Number(day !== null), Number(records.day === day)),
    )
    hints = game.e.jp_hints(session, records.runs)
    pads.reset(!!(hints & 1))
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

  function ride(replay = false, retry = false) {
    // The buttons take a moment to fade, and a second tap on one is not a second run.
    if (friends || !(actions & CAN.ride)) return
    // Starting over from pause ends this attempt. Resuming keeps counting the same one.
    if ((practice || fox) && screen === 'paused') counter.quit()
    if (fox && screen === 'count' && !retry && !replay && fox.next && fox.next.resort !== resort) {
      location.assign(anywhere(fox.next))
      return
    }
    sound.start()
    input.clear()
    // The name of the place gets in the way when runs last seconds, so later runs start without it.
    const go = () => {
      show('riding')
      restartFrames()
      test?.reset()
      if (old && hints & 2) old.place(game.hud.zone)
    }
    if (actions & CAN.join && !day && !practice && game.dropIn()) {
      fresh()
      go()
    } else
      whiteout(() => {
        if (day) day = today() // it may have turned midnight
        // A ticket for the leaderboard names the mountain. Without one, any will do.
        const seed = online?.start(day)
        begin(RIDING, day ? dailySeed(game, day) : seed, replay, undefined, retry)
        go()
      })
  }

  function ghost() {
    if (!fox?.best.ghost.ready) return
    if (screen === 'count') ride(true)
    else if (screen === 'paused') {
      fox.best.ghost.on = !fox.best.ghost.on
      host.onFox(fox.status())
    }
  }

  function opening(index: number) {
    if (!practice || screen !== 'title') return
    const next = OPENINGS[index]
    if (!next || next.flag === startFlag) return
    startFlag = next.flag
    whiteout(() => begin(TITLE))
  }

  function fit(setup: Setup) {
    if (!practice || screen !== 'title') return
    const flags = equipment(setup)
    if (kit === flags) return
    kit = flags
    whiteout(() => begin(TITLE))
  }

  function choose(daily: boolean) {
    if (!(actions & CAN.ride)) return
    day = daily && !practice ? today() : null
    ride()
  }

  function restartFrames() {
    if (!paused) return
    paused = false
    last = 0
    requestAnimationFrame(frame)
  }

  /** Leave a run that is paused or over, and show the title with a new mountain behind it. */
  function home() {
    if (!(actions & CAN.home)) return
    counter.quit()
    sound.start()
    whiteout(() => {
      day = null
      input.clear()
      begin(TITLE)
      show('title')
      restartFrames()
    })
  }

  /** What the end screen says about the run, and keep its records. */
  function finish(h: Readout): Outcome {
    if (practice) {
      const { metres, how, saves, skids } = h
      return { practice: true, rail, metres: Math.floor(metres), how, kmh: game.e.jp_kmh(h.fell), saves, skids }
    }
    if (old) return old.result(h)
    if (test) return test.end(h)
    const run = settle(game, readRecords(records), {
      score: h.score,
      metres: h.metres,
      how: h.how,
      kmh: game.e.jp_kmh(h.fell),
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
    if (runs !== mine || signal.aborted) return
    if (!said) {
      if (online === daily) host.onRank({ place: NOWHERE, note: 'No connection. Score kept on this device.' })
      return
    }
    if (said.place)
      host.onRank({ place: said.place, note: placed(place) && !placed(said.place) ? 'Beaten to it!' : '' })
    else if (online === daily || placed(place)) host.onRank({ place: NOWHERE, note: REFUSED[said.why] })
  }

  function pause(on: boolean) {
    if (on === paused || !(actions & (on ? CAN.pause : CAN.resume))) return
    paused = on
    show(on ? 'paused' : counted ? 'count' : 'riding')
    together?.rest(on)
    if (on) {
      meter?.pause()
      motor.stop()
      sound.pause()
    } else {
      sound.start()
      last = 0
      requestAnimationFrame(frame)
    }
  }

  /** Leave the ride where it is and look at the mountain from above, or fly back and ride on. */
  function above(on: boolean) {
    if (friends || !overview || wiping || !(actions & (on ? CAN.look : CAN.drop))) return
    if (!on) {
      overview.close()
      return
    }
    paused = true
    motor.stop()
    sound.pause()
    show('above')
    together?.rest(true)
    together?.watch(true)
    overview.open(renderer.aspect)
    last = 0
    requestAnimationFrame(gaze)
  }

  function lines(open: boolean) {
    if (!overview || !fox || wiping || !chart) return
    if (!open) {
      if (!menu) return
      clearLines()
      above(false)
      return
    }
    if (screen !== 'above') above(true)
    if (screen !== 'above' || menu) return
    menu = fox.menu()
    overview.routes(new chart.FoxMap(fox.map, menu, fox.route, select))
    host.onLines({ ...menu })
  }

  function clearLines() {
    menu = null
    // Keep the free ride out of the picture until the camera reaches the rider.
    host.onLines('landing')
    overview?.routes(null)
  }

  function select(index: number) {
    if (!menu || !menu.entries[index]) return
    menu.index = index
    host.onLines({ ...menu })
  }

  function follow(ghost = false) {
    if (!fox || !overview || !menu || screen !== 'above' || !(actions & CAN.drop)) return
    const entry = menu.entries[menu.index]
    const choice = ghost ? entry.ghost : entry.choice
    if (!choice) return
    counter.quit()
    sound.start()
    input.clear()
    clearLines()
    begin(RIDING, undefined, ghost, choice)
    land()
  }

  /** Show a real mountain from above first, with the ride waiting at its top. */
  function arrive() {
    step(1 / 60)
    if (fox) renderer.shade(game, 1 / 60)
    else renderer.draw(game, 1 / 60)
    paused = true
    show('above')
    together?.start()
    together?.rest(true)
    together?.watch(true)
    overview!.open(renderer.aspect, fox ? 'Fox run' : 'Drop in here')
    if (fox) lines(true)
    requestAnimationFrame(gaze)
  }

  /** Start a ride at another place on the mountain, and fly down to it. */
  function drop({ x, z, dir }: Start) {
    if (!overview || !hill || !(actions & CAN.drop)) return
    if (fox) {
      counted = false
      counter.quit()
      fox.best.leave()
      host.onFox(null)
    }
    game.startHill(x, z, dir)
    hill.scenery.reset()
    together?.put()
    renderer.freshTrail = true
    renderer.freshEye = true
    land()
  }

  function land() {
    if (!overview) return
    // One frame puts the rider on the snow and the camera behind them.
    step(1 / 60)
    // Drawing the ride once brings the shadows along. The view from above covers it before anybody sees it.
    renderer.draw(game, 1 / 60)
    overview.land()
    if (overview.step(0, renderer.aspect) === 'draw') renderer.above(game)
  }

  /** A frame of the view from above. */
  function gaze(now: number) {
    if (signal.aborted || screen !== 'above') return
    if (lost) {
      requestAnimationFrame(gaze)
      return
    }
    const dt = last ? Math.min(now - last, 50) / 1000 : 1 / 60
    last = now
    together?.idle(dt * 1000)
    const map = overview!.step(dt, renderer.aspect)
    if (map === 'ride') {
      // The next animation frame can be late on a phone. Show the fox before enabling the controls.
      if (fox && game.way.on) renderer.draw(game, 0)
      governor.reset()
      together?.watch(false)
      pause(false)
      return
    }
    if (map === 'draw') renderer.above(game)
    requestAnimationFrame(gaze)
  }

  function resizeMinimap() {
    if (!minimap) return
    minimap.change()
    host.onMinimap(minimap.size)
  }

  /** Leave out the rest of a ride on the lift. Close to the top there is nothing left to leave out. */
  function skipLift() {
    if (screen === 'riding' && onChair()) whiteout(() => game.skipLift())
  }

  function toggleSound() {
    audible = !audible
    host.onSound(audible)
    sound.toggle(audible)
    if (!paused) sound.start()
  }

  /** `real` is the time that passed, which is more than `dt` in slow motion. */
  function step(dt: number, real = dt) {
    together?.before()
    if (hill) {
      const x = game.boardX,
        z = game.boardZ
      game.fillHill()
      const trees = hill.scenery.nearby(x, z)
      if (trees) game.plantHill(trees)
    } else {
      const k = game.prepare()
      if (k >= 0) renderer.strip(k, game.stage)
    }
    const c = input.take(dt),
      l = renderer.quality
    game.frame(dt, c.steer, c.hold, c.flags, renderer.aspect, l.far, l.detail, recorder.at)
    const h = game.hud
    if (!friends) fox?.best.step(h, game.uni)
    if (fox && h.combo >= 3) fox.linked()
    // Events between pictures need the contact just drawn.
    input.air = h.air > 0
    // Keep the last support through takeoff and a missed landing.
    if (practice && h.mode === RIDING && !input.air) rail = h.grind > 0
    // Give each sound the snow and pan under the board at impact.
    sound.frame()
    const impact = game.uni[U.impact]
    for (const e of game.events) {
      const [code, a, b] = e
      hud.event(e)
      test?.event(e)
      if (fox && code === E.crash) fox.fell()
      if (fox && code === E.home) {
        counted = true
        const { distance, tracks, carves, tricks, accuracy, sections, centre, lost } = game.foxScore()
        const card = { points: [distance, tracks, carves, tricks], sections, centre, lost, rolls: fox.rolls }
        if (friends) friends.finish(h.score, { points: card.points, lost, accuracy, birds: h.flock })
        else host.onFox(fox.finish(h.score, h.flock, accuracy, card))
        if (daily && fox.current?.day) void rank(daily, h.score)
        counter.end({ what: '', metres: h.metres, score: h.score })
        show('count')
      } else if (fox && code === E.foxOut) {
        counter.quit()
        if (friends) {
          friends.finish()
          show('count')
        } else counter.start('')
        fox.best.leave()
        host.onFox(null)
      }
      if (!impact || (code !== E.land && code !== E.crash)) sound.event(code, a, b)
    }
    if (impact > 0) {
      sound.event(E.land, game.uni[U.impact + 1], 0)
      sound.event(E.crash, game.uni[U.impact + 2], 0)
    }
    const pulse = game.e.jp_feedback(timing, game.uni.byteOffset, game.uni.length, real, Number(!!old))
    if (pulse && screen === 'riding' && !document.hidden) motor.play(pulse)
    if (hill) host.app.toggleAttribute('data-chair', onChair())
    together?.after(real * 1000, screen === 'riding', h)
    if (screen === 'riding' && friends?.due()) friends.progress(game.way.along, h.score)
    minimap?.frame(h.x, h.z, h.dir, together?.others.all)
    hud.frame(h, dt)
    pads.frame(input)
    if (h.mode === RIDING) test?.frame(h, dt)
    const outcome = game.outcome(session, performance.now())
    if (outcome === 1) {
      const what = Object.entries(FALL).find(([, how]) => how === h.how)?.[0] ?? ''
      counter.end({ what, metres: h.metres, score: h.score })
      host.onResult(finish(h))
      show('over')
    }
    if (outcome === 2 && screen === 'title' && !wiping) whiteout(() => begin(TITLE))
    return h
  }

  function frame(now: number) {
    if (paused || signal.aborted || (friends && screen === 'count')) return
    requestAnimationFrame(frame)
    if (lost) return
    const ms = last ? now - last : 16.7
    last = now
    if (ms <= 0) return
    const activeMeter = screen === 'riding' && !wiping ? meter : undefined
    const start = activeMeter ? performance.now() : 0
    // A resize clears the canvas. Draw the new size before returning to the browser.
    governor.frame(ms)
    if (screen === 'riding') counter.frame(ms, renderer.level)
    const dt = game.e.jp_elapsed(timing, ms)
    const h = step(dt, game.e.jp_real_time(timing))
    const drawn = activeMeter ? performance.now() : 0
    renderer.draw(game, dt)
    if (activeMeter) {
      const reading = activeMeter.frame(now, drawn - start, performance.now() - drawn, renderer, h)
      if (reading) {
        const label = document.getElementById('fps')
        if (label && label.textContent !== reading) label.textContent = reading
      }
    }
  }

  // One touch anywhere and you are riding again. The short wait saves you from a thumb that was still jumping.
  const held = () => host.app.hasAttribute('data-held'),
    again = () =>
      screen === 'over' &&
      !!game.e.jp_again(session, performance.now()) &&
      !held() &&
      !!document.getElementById('again')
  let touch = false
  function pointer() {
    host.app.removeAttribute('data-keys')
    host.app.toggleAttribute('data-touched', touch)
  }
  window.addEventListener(
    'pointerdown',
    (e) => {
      touch = e.pointerType === 'touch'
      // The guide changes height. Keep the button under the pointer until the click.
      if ((e.target as Element).closest('button, a')) return
      pointer()
      if (again()) ride()
    },
    { signal },
  )
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return
      if (!paused && e.key.toLowerCase() !== 'm') sound.wake()
      host.app.removeAttribute('data-touched')
      host.app.toggleAttribute('data-keys', true)
    },
    { signal, capture: true },
  )
  // Somebody who does nothing for a while leaves the others alone.
  for (const type of ['pointerdown', 'pointermove', 'keydown'] as const)
    window.addEventListener(type, () => together?.here(), { signal, passive: true })
  // Lifting a finger counts as a tap to the browser, and touching down does not.
  window.addEventListener('pointerup', () => paused || sound.wake(), { signal })
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.repeat || reserved(e) || host.app.inert) return
      const control = e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement
      if (control && (e.key === ' ' || e.key === 'Enter')) return
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
      if (key === 'm') toggleSound()
      else if (practice && key === 'g' && !e.shiftKey && screen !== 'title') toggleFps()
      // The way out is a button in the game, and a link on a real mountain.
      else if (key === 'h' && (screen === 'paused' || screen === 'over'))
        document.querySelector<HTMLElement>('#leave')?.click()
      else if (menu && screen === 'above') {
        if (key === 'Enter' || key === ' ') {
          e.preventDefault()
          follow()
        } else if (key === 'Escape' || key === 'o') {
          if (fox?.current) lines(false)
          else document.getElementById('fox-free')?.click()
        } else if (key.startsWith('Arrow') || key === 'Home' || key === 'End') {
          e.preventDefault()
          const n = menu.entries.length,
            by = key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1
          select(key === 'Home' ? 0 : key === 'End' ? n - 1 : (menu.index + by + n) % n)
          document.getElementById('fox-lines')?.querySelectorAll('input')[menu.index]?.focus({ preventScroll: true })
        }
      } else if (overview && screen === 'above') {
        if (key === 'o' || key === 'Escape') above(false)
        else if (key === 'Tab' && !control) {
          e.preventDefault()
          overview.next(e.shiftKey ? -1 : 1)
          find('places').focus()
        } else if (key === 'Enter') {
          const at = overview.picked()
          if (at) drop(at)
          else above(false)
        }
      } else if (screen === 'count' && (key === 'o' || key === 'Escape')) above(true)
      else if (overview && screen === 'riding' && key === 'o') above(true)
      else if (minimap && screen === 'riding' && key === 'Tab' && !control && !e.shiftKey) {
        // The first Tab changes the small map. The next one moves on.
        e.preventDefault()
        resizeMinimap()
        find('map').focus()
      } else if (key === 'Escape' || key === 'p') pause(!paused)
      else if (key === 'Enter' && screen === 'riding') skipLift()
      else if (key === 'Enter' || key === ' ') {
        if (((screen === 'title' || screen === 'count') && !held()) || again()) ride()
        else if (screen === 'paused') pause(false)
      }
    },
    { signal },
  )
  // After a pointer click, Space should jump. Keyboard users keep their place.
  window.addEventListener(
    'click',
    (e) => {
      if (!e.detail) return
      pointer()
      if (screen === 'riding' || screen === 'above') (e.target as Element).closest('button')?.blur()
    },
    { signal },
  )
  /** Redraw a pause even if the screen turned while there was no picture. */
  function redraw() {
    const { far, detail } = renderer.quality
    if (screen === 'above') {
      renderer.shade(game, 0)
      renderer.above(game)
    } else {
      game.frame(0, 0, 0, 0, renderer.aspect, far, detail)
      renderer.draw(game, 0)
    }
  }

  window.addEventListener(
    'resize',
    () => {
      if (lost || renderer.gl.isContextLost()) return
      renderer.resize()
      if (screen === 'paused' || (friends && screen === 'loading')) redraw()
    },
    { signal },
  )
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) {
        pause(true)
        motor.stop()
        sound.pause()
      } else {
        last = 0
        governor.reset()
        if (!paused) sound.resume()
      }
    },
    { signal },
  )
  view.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault()
      motor.stop()
      sound.pause()
      if (restore || (!hill && screen === 'title' && !wiping)) {
        lost = true
        pause(true)
        host.onTrouble('Restoring the picture')
      } else {
        paused = true
        host.onTrouble('The graphics were reset. Reload the page to keep riding.')
      }
    },
    { signal },
  )
  view.addEventListener(
    'webglcontextrestored',
    () => {
      if (!lost) return
      try {
        if (restore) {
          // Keep the Blood state, the recording and the ghost. No extra step or new run.
          restore()
          hill = renderer.hill
        } else {
          // The title has no recording. A new descent fills every strip in the empty buffer.
          renderer.prepare()
          begin(TITLE)
        }
        redraw()
        last = 0
        governor.reset()
        lost = false
        if (!paused && !document.hidden) sound.resume()
        host.onTrouble('')
      } catch {
        host.onTrouble('The picture could not be restored')
      }
    },
    { signal },
  )
  signal.addEventListener(
    'abort',
    () => {
      overview?.dispose()
      if (window.japow?.game === game) delete window.japow
      motor.stop()
      sound.close()
      together?.stop()
    },
    { once: true },
  )

  begin(TITLE, undefined, false, summit)
  if (friends) {
    // Draw the line before reporting Ready. The clock, input and score begin on this rider's start.
    step(0)
    renderer.draw(game, 0)
    friends.prepared()
    const wait = () => {
      if (signal.aborted) return
      if (lost || !friends.go() || document.hidden) {
        requestAnimationFrame(wait)
        return
      }
      show('riding')
      input.clear()
      last = 0
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(wait)
  } else if (hill && !summit) arrive()
  else {
    show(summit ? 'riding' : 'title')
    requestAnimationFrame(frame)
  }

  // The checks in tools/browser drive the game through this.
  window.japow = {
    game,
    renderer,
    hud,
    sound,
    input,
    governor,
    begin,
    step,
    ride,
    pause,
    show,
    get together() {
      return together
    },
    U,
    D,
  }
  return {
    ride,
    ghost,
    retry: () => ride(false, true),
    lines,
    select,
    follow,
    choose,
    opening,
    fit,
    home,
    pause,
    toggleSound,
    toggleFps,
    report: () => meter?.report() ?? null,
    toggleVibration: () => motor.toggle(),
    skipLift,
    above,
    rename: () => together?.rename(),
    resizeMinimap,
    sign: (name) => (online ?? daily)?.sign(name) ?? Promise.resolve({ wrong: 'Not on this mountain' }),
    refresh: () => (online ?? daily)?.refresh() ?? Promise.resolve(false),
  }
}

declare global {
  interface Window {
    japow?: Record<string, unknown>
    japowModule?: Promise<Response>
  }
}
