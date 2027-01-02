// The readout of the run: the way to the great gate, the score, the flock and the speed. Like engine/hud.ts it writes
// to its elements itself, because it changes up to sixty times a second.

import { Coach } from './coach'
import { Meter, find, mark, nameButter, nameSlide, nameTrick, replay } from './hud'
import { E, RIDING, type Game, type GameEvent, type Readout } from './module'
import { GREAT_M } from './records'

/** Classes for the elements made here. */
const BIRD = 'bird -mr-[max(.5em,1.25em-(46vw-var(--side)-3.5em)/var(--birds))] size-[1.25em] animate-hop'
const CALL = 'origin-right animate-call text-[clamp(17px,5vmin,32px)] leading-[1.3] text-balance'
const POINTS = 'ml-auto block w-fit text-[.82em] text-yuzu'
const LOST = 'absolute left-full top-0 ml-2 animate-call whitespace-nowrap text-[20px] text-fox'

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
  private foxTurn = 0
  private progress = -1
  private rate = -1
  private left = -1
  private readonly touch: () => boolean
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
    private readonly game: Game,
    app: HTMLElement,
    private readonly teach: boolean,
    private readonly fox = false,
  ) {
    mark(this.calls, 'fox', fox)
    this.meter = new Meter(game)
    this.touch = () =>
      (!this.fox || !app.hasAttribute('data-keys')) &&
      (app.hasAttribute('data-touched') || matchMedia('(pointer: coarse)').matches)
    this.coach = new Coach(game, this.counts, this.touch)
    this.reset(0, 0)
  }

  /** `far` is the furthest the player has been, in metres, and `best` the score to beat. */
  reset(far: number, best: number) {
    this.meter.reset(best)
    this.hold = 0
    this.score = this.kmh = this.way = -1
    this.coach.reset()
    // A retry cannot lose any of the birds from the previous run.
    this.birds = 0
    this.foxTurn = 0
    this.count(0)
    if (this.fox) {
      this.progress = -1
      this.rate = -1
      this.link(0, 0)
      this.point(0)
      const message = document.getElementById('fox-centre')
      if (message) {
        mark(message, 'on', false)
        message.textContent = ''
      }
    }
    mark(this.tally, 'on', false)
    this.calls.replaceChildren()
    mark(this.hint, 'on', false)
    mark(this.done.parentElement!, 'there', false)
    mark(this.furthest, 'on', far > 60 && far < GREAT_M)
    this.furthest.style.left = `${Math.min(far / GREAT_M, 1) * 100}%`
  }

  private call(text: string, earned: number | string = 0, hold = 0) {
    if (this.hold > 0) return null
    this.hold = hold
    const d = document.createElement('div')
    d.className = CALL
    d.textContent = text
    if (earned) {
      const s = document.createElement('small')
      s.className = POINTS
      if (typeof earned === 'number' && earned < 0) {
        s.classList.add('text-[#ffb19a]!')
        s.textContent = '−' + (-earned).toLocaleString('en')
      } else s.textContent = typeof earned === 'string' ? earned : `+${earned.toLocaleString('en')}`
      d.append(s)
    }
    // One callout at a time: a new one replaces what is still fading.
    this.calls.replaceChildren(d)
    return d
  }

  private link(rate: number, left: number) {
    const part = Math.ceil(100 * left)
    if (this.rate === rate && this.left === part) return
    const chain = document.getElementById('fox-chain')
    if (!chain) return
    if (this.rate !== rate) {
      this.rate = rate
      mark(chain, 'on', rate > 0)
      const value = find('fox-rate')
      value.textContent = rate ? '×' + rate : ''
      mark(chain, 'full', rate === 3)
      if (rate) replay(value)
    }
    this.left = part
    if (rate) find('fox-time').style.scale = String(part / 100) + ' 1'
  }

  private landed(name: string, points: number) {
    if (this.fox && points) {
      // A landing takes precedence over the suggestion at the arrows.
      this.hold = 0
      this.call(name, points, 0.9)
    } else this.call(name, points)
    if (!this.fox || points) this.reward()
  }

  private roll(turn: number, which: number) {
    const touch = this.touch()
    if (which === 2) this.call('360 grab', touch ? 'Flick right, hold' : 'Shift + L', 0.55)
    else if (which === 3) this.call('Flip + 180', touch ? 'Flick up left' : 'I + J', 0.55)
    else if (which === 4) this.call('Backflip', touch ? 'Flick up' : 'Press I', 0.55)
    else if (which === 5) this.call('Flip + grab', touch ? 'Flick down, hold' : 'Shift + K', 0.55)
    else this.call('Spin', touch ? (turn < 0 ? 'Flick left' : 'Flick right') : turn < 0 ? 'Press J' : 'Press L', 0.55)
  }

  private reward() {
    replay((this.fox && document.getElementById('fox-score')) || this.tally)
  }

  event([code, a, b, points]: GameEvent) {
    switch (code) {
      case E.foxHint:
        this.point(a)
        break
      case E.foxHold: {
        const message = document.getElementById('fox-centre')
        if (message) {
          message.textContent = 'Centre +' + points
          replay(message)
          this.reward()
        }
        break
      }
      case E.foxLeap:
        this.roll(a, b)
        break
      case E.foxGrab: {
        this.hold = 0
        const cue = this.call(nameTrick(0, a), this.touch() ? 'Let go' : 'Release Shift')
        // On a short roll the fade in would take half the time left to let go.
        if (cue) cue.style.animationDelay = '-300ms'
        break
      }
      case E.foxMiss:
        this.hold = 0
        if (a) this.call('Late grab', 'Let go sooner', 1)
        else this.call('Off balance', 'Land straight', 1)
        break
      case E.foxOut:
        if (this.fox) {
          this.hold = 0
          this.call('Free ride', 0, 1.3)
        }
        break
      case E.crash:
        if (this.fox && document.getElementById('fox-birds')) {
          this.hold = this.foxTurn = 0
          const message = document.getElementById('fox-centre')
          if (message) mark(message, 'on', false)
          this.call(a === 0 ? 'Fall' : a === 1 ? '1 bird flew ahead' : `${a} birds flew ahead`, points, 1.3)
        }
        break
      case E.pop:
        if (a) this.call(a > 0 ? 'Nollie' : 'Ollie')
        break
      case E.trick:
        this.landed(nameTrick(a, b), points)
        break
      case E.butter:
        this.landed(!a && b < 0 ? 'Nose press' : nameButter(a), points)
        break
      case E.slide:
        this.call(nameSlide(a), points)
        this.reward()
        break
      case E.slash:
        if (this.fox && points) this.call('Powder slash', points)
        break
      case E.carve:
        if (this.fox && document.getElementById('fox-birds')) {
          this.foxTurn = points
          // A chain can include turns across a straight. Count only bends in the prints.
          const turns = points && this.game.way.bends
          if (turns) {
            this.call(turns > 1 ? `${turns} linked carves` : 'Carved the bend', points)
            this.reward()
          } else if (points) this.call(b < 0 ? 'Switch carve' : b > 1.16 ? 'Deep carve' : 'Clean carve', points)
        } else if (b < -0.75) this.call('Switch carve', points)
        else if (a > 1) this.call(`Clean carve x${a}`, points)
        break
      case E.bird:
        if (this.fox && b > 0) {
          // A bird for the third turn replaces the call for that turn. Keep its points in view.
          const reward = this.foxTurn ? `+${this.foxTurn} · 1 bird` : '+1 bird'
          this.hold = 0
          this.call(`${b} clean carves`, reward, 1.2)
          this.foxTurn = 0
        } else if (points) this.call('Full flock', points)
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
    const paw = this.fox && document.getElementById('fox-line')
    if (paw) {
      this.link(h.combo, h.comboLeft)
      mark(paw, 'on', h.fox === 1 && h.tumble <= 0)
      const progress = Math.floor(100 * this.game.foxHold)
      if (progress !== this.progress) {
        this.progress = progress
        const ring = find('fox-ring'),
          fill = find('fox-progress')
        mark(ring, 'on', progress > 0)
        mark(fill, 'full', progress === 100)
        fill.setAttribute('stroke-dashoffset', String(100 - progress))
      }
    }
    if (score !== this.score) {
      const text = (this.score = score).toLocaleString('en')
      if (paw) find('fox-score').textContent = text
      else {
        // Reserve the other half of the sky for the trick being named.
        if (text.length !== this.tally.textContent?.length)
          this.tally.style.setProperty('--fit', `calc((46vw - var(--side)) / ${0.74 * text.length})`)
        this.tally.textContent = text
      }
    }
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

  private point(side: number) {
    const hint = document.getElementById('fox-hint')
    if (hint)
      hint.textContent = side === 0 ? '' : side === 2 ? 'Fox ahead' : side < 0 ? '← Follow the fox' : 'Follow the fox →'
  }

  /** Show this many birds, what they multiply points by, and any that have just left. */
  private count(birds: number) {
    if (this.fox) {
      this.birds = birds
      const count = document.getElementById('fox-birds')
      if (count) {
        count.textContent = String(birds)
        find('fox-bonus').textContent = birds ? `+${this.game.e.jp_fox_bonus(birds)}%` : ''
        if (birds) replay(count)
      }
      return
    }
    const sitting = this.flock.getElementsByTagName('i'),
      lost = this.birds - birds
    while (sitting.length > birds) sitting[0].remove()
    while (sitting.length < birds) {
      const bird = document.createElement('i')
      bird.className = BIRD
      this.flock.prepend(bird)
    }
    this.flock.style.setProperty('--birds', String(Math.max(1, birds)))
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
