// The readout of the run: the way to the great gate, the score, the flock and the speed. Like engine/hud.ts it writes
// to its elements itself, because it changes up to sixty times a second.

import { Coach } from './coach'
import { Meter, find, mark, nameButter, nameSlide, nameTrick, replay } from './hud'
import { E, RIDING, type Game, type GameEvent, type Readout } from './module'
import { GREAT_M } from './records'

/** Classes for the elements made here. */
const BIRD = 'bird -mr-[9px] size-[26px] animate-hop'
const CALL = 'absolute inset-x-0 animate-call px-4 text-[clamp(22px,6.6vmin,34px)] leading-[1.15]'
const POINTS = 'block text-[.72em] text-yuzu'
const LOST = 'absolute left-full top-0 ml-2 animate-call whitespace-nowrap text-[20px] text-shu'

const LEARNT = 'japow-coach'
function learnt(): Record<string, number> {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(LEARNT) ?? '{}')
    return typeof kept === 'object' && kept ? (kept as Record<string, number>) : {}
  } catch {
    return {}
  }
}

export class RunHud {
  private score = -1
  private hold = 0 // seconds that the callout on show may not be replaced
  private readonly meter: Meter
  private birds = -1
  private kmh = -1
  private way = -1
  private readonly counts = learnt()
  private readonly coach: Coach
  private readonly tally = find('run-score')
  private readonly flock = find('run-flock')
  private readonly times = find('run-times')
  private readonly speed = find('run-speed')
  private readonly calls = find('run-calls')
  private readonly hint = find('run-tip')
  private readonly done = find('run-way')
  private readonly furthest = find('run-far')

  /** `teach` turns the coaching on. The playtest builds go without, so that they measure the game and not the words. */
  constructor(
    game: Game,
    app: HTMLElement,
    private readonly teach: boolean,
    private readonly practice: boolean,
  ) {
    this.meter = new Meter(game)
    this.coach = new Coach(
      game,
      this.counts,
      () => app.hasAttribute('data-touched') || matchMedia('(pointer: coarse)').matches,
    )
    this.reset(0, 0)
  }

  /** `far` is the furthest the player has been, in metres, and `best` the score to beat. */
  reset(far: number, best: number) {
    this.meter.reset(best)
    this.hold = 0
    this.score = this.kmh = this.way = -1
    this.coach.reset()
    this.calls.replaceChildren()
    mark(this.hint, 'on', false)
    mark(this.done.parentElement!, 'there', false)
    mark(this.furthest, 'on', far > 60 && far < GREAT_M)
    this.furthest.style.left = `${Math.min(far / GREAT_M, 1) * 100}%`
  }

  private call(text: string, points = 0, hold = 0) {
    if (this.hold > 0) return
    this.hold = hold
    const d = document.createElement('div')
    d.className = CALL
    d.textContent = text
    if (points) {
      const s = document.createElement('small')
      s.className = POINTS
      s.textContent = `+${points.toLocaleString('en')}`
      d.append(s)
    }
    // One callout at a time: a new one replaces what is still fading.
    this.calls.replaceChildren(d)
  }

  event([code, a, b, points]: GameEvent) {
    switch (code) {
      case E.pop:
        if (a) this.call(a > 0 ? 'Nollie' : 'Ollie')
        break
      case E.trick:
        this.call(nameTrick(a, b), points)
        replay(this.tally)
        break
      case E.butter:
        this.call(!a && b < 0 ? 'Nose press' : nameButter(a), points)
        replay(this.tally)
        break
      case E.slide:
        this.call(nameSlide(a), points)
        replay(this.tally)
        break
      case E.carve:
        if (this.practice && b < -0.75) this.call('Switch carve', points)
        else if (a > 1) this.call(`Clean carve x${a}`, points)
        break
      case E.bird:
        if (points) this.call('Full flock', points)
        break
      case E.save:
        this.call('Saved!')
        break
      case E.great:
        this.hold = 0
        this.call('The great gate!', 0, 1.4)
        mark(this.done.parentElement!, 'there', true)
        break
    }
  }

  frame(h: Readout, dt: number) {
    this.hold -= dt
    const { score, kmh, way, beaten } = this.meter.frame(h, dt)
    if (beaten) this.call('New best!', 0, 1.2)
    if (score !== this.score) this.tally.textContent = (this.score = score).toLocaleString('en')
    if (kmh !== this.kmh) this.speed.textContent = String((this.kmh = kmh))
    if (way !== this.way) this.done.style.width = `${(this.way = way)}%`
    if (h.flock !== this.birds) this.count(h.flock)
    // The mountain also moves behind the title, where nobody could read a lesson.
    const line = this.teach && h.mode === RIDING ? this.coach.frame(h, dt) : null
    if (line) {
      this.hint.textContent = line
      replay(this.hint)
      try {
        localStorage.setItem(LEARNT, JSON.stringify(this.counts))
      } catch {
        /* storage can be blocked */
      }
    }
  }

  /** Show this many birds, what they multiply points by, and any that have just left. */
  private count(birds: number) {
    const sitting = this.flock.getElementsByTagName('i'),
      lost = this.birds - birds
    while (sitting.length > birds) sitting[0].remove()
    while (sitting.length < birds) {
      const bird = document.createElement('i')
      bird.className = BIRD
      this.flock.prepend(bird)
    }
    this.times.textContent = birds ? `x${birds + 1}` : ''
    if (lost > 0) {
      const gone = document.createElement('b')
      gone.className = LOST
      gone.textContent = `-${lost}`
      this.times.append(gone)
    }
    this.birds = birds
  }
}
