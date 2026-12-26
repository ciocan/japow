// The readout while riding: gates, score, flock, callouts, thumbs and the fox's trust. It changes up to sixty
// times a second, so it writes to the elements in components/hud.tsx itself instead of going through React.

import type { Input } from './input'
import { scored, type EdgeMode } from './edge'
import { E, RIDING, type GameEvent, type Readout } from './module'

/** Classes for the elements made here. */
const BIRD = 'bird -mr-[9px] size-[26px] animate-hop'
const FLOCK = 'ml-[17px] text-[20px] font-normal group-data-empty/flock:ml-0'
const CALL = 'absolute inset-x-0 animate-call px-4 text-[clamp(22px,6.6vmin,34px)] leading-[1.15]'
const POINTS = 'block text-[.72em] text-yuzu'

const PLACES = [
  ['Powder bowl', '粉雪'],
  ['Birch glade', '白樺'],
  ['Pillow storm', '吹雪'],
  ['Golden gully', '夕焼'],
  ['Lantern night', '灯籠'],
  ['Fun park', '遊園'],
  ['Carving piste', '圧雪'],
  ['Snow monsters', '樹氷'],
  ['Twilight pipe', '薄明'],
]
const GRABS = ['', 'indy', 'mute', 'stalefish', 'melon', 'japan']
// Shown the first two times a zone comes round.
const TIPS: Record<number, string[] | undefined> = {
  0: ['Go through the gates', 'Off line? Jump the fence'],
  5: ['Tricks score double in here', 'Ride up a ramp to slide its rail', 'Flick your right thumb to flip or spin'],
  6: [
    'Lean hard, then swap edges to link carves',
    'Pull down to press, then slide to butter',
    'Butter half a turn to carve the mirror image',
  ],
  8: ['Carve up a wall and jump at the top'],
}

/** Name a trick from signed half turns and packed flips, as Game.land reports it. */
export function nameTrick(half: number, packed: number) {
  const kind = ((packed % 10) + 10) % 10,
    grab = GRABS[kind] ?? ''
  const flips = Math.round((packed - kind) / 10)
  const words: string[] = []
  if (flips)
    words.push(
      ['', '', 'Double ', 'Triple ', 'Quad '][Math.min(Math.abs(flips), 4)] + (flips > 0 ? 'backflip' : 'front flip'),
    )
  if (half) words.push((flips ? '' : half < 0 ? 'Frontside ' : 'Backside ') + Math.abs(half) * 180)
  if (grab) words.push(words.length ? grab : `${grab} grab`)
  const text = words.join(' ') || 'Big air'
  return text[0].toUpperCase() + text.slice(1)
}

const SLIDES: Record<number, string | undefined> = {
  10: 'Rail 50-50',
  11: 'Boardslide',
  20: 'Box 50-50',
  21: 'Box slide',
}

/** Name a slide from its packed code: 10 for a rail or 20 for a box, plus 1 when ridden sideways. */
export function nameSlide(code: number) {
  return SLIDES[code] ?? 'Slide'
}

export function nameButter(half: number) {
  return half ? `Butter ${Math.abs(half) * 180}` : 'Tail press'
}

/** How a run ended, for the screen that follows it. */
export interface Result {
  gates: number
  bestGates: number
  newGates: boolean
  points: number
  newPoints: boolean
  metres: number
  trick: string
}

/** Set or clear a bare attribute that Tailwind's `data-*` variants look for. */
function mark(e: Element, name: string, on: boolean) {
  e.toggleAttribute(`data-${name}`, on)
}

/** Play an element's `data-on` animation from the start. */
function replay(e: HTMLElement) {
  mark(e, 'on', false)
  // Reading the layout makes the browser notice that it was off.
  e.getBoundingClientRect()
  mark(e, 'on', true)
}

const hold = (v: number, most: number) => Math.max(-most, Math.min(most, v))

/** Move a ring under its thumb, with the knob this far from the middle. Without a thumb it goes back to its place. */
function put(ring: HTMLElement, thumb: { x0: number; y0: number } | null, dx: number, dy: number) {
  const knob = ring.children[1] as HTMLElement
  mark(ring, 'on', !!thumb)
  if (!thumb) {
    ring.style.transform = knob.style.transform = ''
    return
  }
  // A ring that is not shown has no place to measure from.
  const x = ring.offsetLeft ? thumb.x0 - ring.offsetLeft - 60 : 0
  ring.style.transform = `translate(${x.toFixed(1)}px, ${(thumb.y0 - ring.offsetTop - 60).toFixed(1)}px)`
  knob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`
}

function find(id: string) {
  const e = document.getElementById(id)
  if (!e) throw new Error(`The page has no #${id}.`)
  return e
}

function saved(key: string) {
  try {
    return Number(localStorage.getItem(key)) || 0
  } catch {
    return 0
  }
}
function save(key: string, value: number) {
  try {
    localStorage.setItem(key, String(value))
  } catch {
    /* storage can be blocked */
  }
}

/** The game was spelled differently at first; a best score from then still counts. */
function savedBest() {
  try {
    return saved(
      Object.keys(localStorage)
        .filter((k) => /^jap.w-best$/.test(k))
        .sort()
        .at(-1) ?? 'japow-best',
    )
  } catch {
    return 0
  }
}

export class Hud {
  best = savedBest()
  top = saved('japow-gates')
  runs = 0
  private passed = 0
  private score = -1
  private flocked = -1
  private paws = -1
  private combo = 0
  private shown = 0
  private trick: { name: string; points: number } | null = null
  private tips: string[] = []
  private readonly told: Record<number, number> = {}
  private readonly gates = find('gates')
  private readonly tally = find('score')
  private readonly flock = find('flock')
  private readonly calls = find('calls')
  private readonly combos = find('combo')
  private readonly where = find('place')
  private readonly hint = find('tip')
  private readonly fox = find('fox')
  private readonly rings = find('pads')

  /** `lab` is the greybox step being ridden. All show the speed, and all but step 1 a score and birds. */
  constructor(
    signal: AbortSignal,
    private readonly lab: EdgeMode | null = null,
  ) {
    this.hint.addEventListener('animationend', () => this.tip(), { signal })
    this.reset()
  }

  reset() {
    this.runs++
    this.passed = 0
    this.gates.textContent = '0'
    mark(this.rings, 'new', this.runs < 6)
    this.tips = []
    this.trick = null
    this.shown = 0
    this.score = -1
    this.combo = 0
    this.calls.replaceChildren()
    mark(this.combos, 'on', false)
    mark(this.hint, 'on', false)
  }

  private keep(name: string, points: number) {
    if (!this.trick || points > this.trick.points) this.trick = { name, points }
  }

  private call(text: string, points = 0) {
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

  place(zone: number) {
    const [name, kanji] = this.where.children
    ;[name.textContent, kanji.textContent] = PLACES[zone]
    this.told[zone] = (this.told[zone] ?? 0) + 1
    replay(this.where)
    this.tips = this.told[zone] <= 2 ? [...(TIPS[zone] ?? [])] : []
    this.tip()
  }

  /** Show the next tip in line, if there is one. */
  private tip() {
    const text = this.tips.shift()
    mark(this.hint, 'on', false)
    if (!text) return
    this.hint.textContent = text
    replay(this.hint)
  }

  event([code, a, b, points]: GameEvent) {
    if (this.lab) {
      if (code === E.save) this.call('Saved')
      else if (code === E.great) this.call('The great gate!')
      else if (code === E.trick) this.call(nameTrick(a, b), points)
      else if (code === E.slide) this.call(nameSlide(a), points)
      else if (code === E.carve && a > 1) this.call(`Clean carve x${a}`, points)
      return
    }
    switch (code) {
      case E.trick: {
        const name = nameTrick(a, b)
        this.keep(name, points)
        this.call(name, points)
        break
      }
      case E.slide:
        this.keep(nameSlide(a), points)
        this.call(nameSlide(a), points)
        break
      // A negative depth means the rider was switch.
      case E.carve:
        if (a > 1 || Math.abs(b) > 1.16)
          this.call(`${b < 0 ? 'Mirror carve' : b > 1.16 ? 'Laid-out carve' : 'Carve'}${a > 1 ? ` x${a}` : ''}`, points)
        break
      case E.butter:
        this.keep(nameButter(a), points)
        this.call(nameButter(a), points)
        break
      // A negative count means the fence was jumped.
      case E.gate:
        if (b < 0) this.call('Over the fence', points)
        break
      case E.brush:
        this.call(a === 0 ? 'Tree shake' : 'Birch brush', points)
        break
      case E.close:
        this.call('Close one', points)
        break
      case E.slash:
        this.call('Deep carve', points)
        break
      case E.place:
        this.place(a)
        break
      case E.foxIn:
        this.fox.firstElementChild!.textContent = 'Follow the fox'
        break
      case E.foxJoy:
        this.call('The fox trusts you', points)
        break
    }
  }

  /** Draw the rings under the thumbs, or where the thumbs should go. */
  pads({ left, right, pull, reach }: Input) {
    const [l, r] = this.rings.children as Iterable<HTMLElement> as [HTMLElement, HTMLElement]
    put(l, left, left ? hold(left.x - left.x0, reach) : 0, pull ? 34 : 0)
    put(r, right, right ? hold(right.x - right.x0, 40) : 0, right ? hold(right.y - right.y0, 40) : 0)
  }

  frame(h: Readout, dt: number) {
    if (this.lab) {
      const kmh = Math.round(h.speed * 3.6)
      if (kmh !== this.passed) this.gates.textContent = String((this.passed = kmh))
      if (!scored(this.lab)) return
    } else if (h.gates !== this.passed && h.mode === RIDING) {
      this.passed = h.gates
      this.gates.textContent = String(h.gates)
      replay(this.gates)
    }
    // Points roll up rather than jump.
    this.shown += (h.score - this.shown) * (1 - Math.exp(-9 * dt))
    if (h.score - this.shown < 1) this.shown = h.score
    const score = Math.floor(this.shown)
    if (score !== this.score) {
      this.score = score
      this.tally.textContent = score.toLocaleString('en')
    }
    if (h.flock !== this.flocked) this.count(h.flock)
    // The bar under the combo is the time left to add to it.
    const combo = h.mode === RIDING && h.combo > 1 ? h.combo : 0,
      [label, bar] = this.combos.children as Iterable<HTMLElement> as [HTMLElement, HTMLElement]
    if (combo !== this.combo) {
      mark(this.combos, 'on', combo > 0)
      if (combo) label.textContent = `${combo} trick combo`
      this.combo = combo
    }
    if (combo) bar.style.transform = `scaleX(${h.comboLeft.toFixed(3)})`
    const paws = h.fox < 0 || h.mode !== RIDING ? -1 : Math.floor(h.fox * 6 + 0.02)
    if (paws !== this.paws) {
      mark(this.fox, 'on', paws >= 0)
      ;[...this.fox.lastElementChild!.children].forEach((e, i) => mark(e, 'in', i < paws))
      this.paws = paws
    }
  }

  /** Show this many birds, and what they multiply points by. */
  private count(birds: number) {
    const f = this.flock,
      sitting = f.getElementsByTagName('i')
    while (sitting.length > birds) sitting[0].remove()
    while (sitting.length < birds) {
      const bird = document.createElement('i')
      bird.className = BIRD
      f.prepend(bird)
    }
    let b = f.querySelector('b')
    if (!b) {
      b = document.createElement('b')
      b.className = FLOCK
      f.append(b)
    }
    b.textContent = birds ? `x${birds + 1}` : this.lab ? 'No birds' : 'No birds left'
    mark(f, 'empty', !birds)
    this.flocked = birds
  }

  /** Close the run: keep its records and say how it went. */
  result(h: Readout): Result {
    const points = Math.floor(h.score),
      { gates } = h
    const result = {
      gates,
      points,
      metres: Math.floor(h.metres),
      trick: this.trick?.name ?? 'None yet',
      newGates: gates > this.top,
      bestGates: Math.max(gates, this.top),
      newPoints: points > this.best,
    }
    if (result.newGates) {
      this.top = gates
      save('japow-gates', gates)
    }
    if (result.newPoints) {
      this.best = points
      save('japow-best', points)
    }
    return result
  }
}
