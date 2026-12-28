// Riding a resort together: sends where the player is, and shows where the others are. The game loads this for a resort
// only, and without a connection it does nothing but keep the lifts on time.

import { Crowd } from './crowd'
import type { Hill } from './hill'
import { ownJacket, JACKETS } from './jackets'
import { Chairs } from './lift'
import { Live, type Note } from './live'
import { U, type Game } from './module'
import { shownName } from './name'
import { Others } from './others'
import type { Overview } from './overview'
import { pack } from './pose'
import { LEVELS, type Renderer } from './render'
import type { Resort } from './resort'
import { Snow } from './snow'
import { Tags } from './tags'
import { FALLING, FLYING, low, MOVED } from './wire'

const LIVE = 'wss://live.japow.run',
  POSE_MS = 100,
  CHAIR_MS = 1000

/** Where the server for a resort is. While developing there is none, unless the address of the page asks for one:
 *  `?live` is the real one, and `?live=ws://localhost:9410` another. */
function address(resort: string) {
  const asked = import.meta.env.DEV ? new URLSearchParams(location.search).get('live') : ''
  return asked === null ? null : `${asked || LIVE}/ws/${resort}`
}

export class Together {
  readonly others: Others
  private readonly live: Live
  private readonly tags: Tags
  private readonly snow: Snow
  private readonly crowd: Crowd
  private readonly chairs: Chairs[]
  private readonly online: boolean
  private jump = true // the lifts' clock may, because nobody saw the last picture
  private moved = true // the player was put somewhere else
  private due = 0
  private sat: { lift: number; departed: number; at: number } | null = null

  constructor(
    resort: string,
    private readonly game: Game,
    private readonly map: Resort,
    private readonly renderer: Renderer,
    hill: Hill,
    overview: Overview,
    tags: HTMLElement,
    note: (n: Note) => void,
  ) {
    const jacket = ownJacket(),
      url = address(resort)
    this.others = new Others(map)
    this.chairs = map.lifts.map((l) => new Chairs(l))
    this.tags = new Tags(tags, this.others, map)
    this.online = url !== null
    this.live = new Live(url ?? '', jacket, shownName(), {
      frame: (m) => this.others.frame(m, this.live.now()),
      dots: (at) => overview.dots(at),
      lost: () => {
        this.others.clear()
        overview.dots([])
      },
      note,
    })
    renderer.jacket = JACKETS[jacket].flat()
    renderer.crowd = this.crowd = new Crowd(renderer, this.others, hill)
    this.snow = new Snow(game, map)
  }

  start() {
    if (this.online) this.live.start()
  }
  stop() {
    this.live.stop()
  }
  /** The player did something. */
  here() {
    if (this.online) this.live.here()
  }
  rename() {
    this.live.rename(shownName())
  }
  /** The ride stands still, or goes on. */
  rest(on: boolean) {
    this.live.rest(on)
    this.jump = true
  }
  /** The view of the whole mountain is open. */
  watch(on: boolean) {
    this.live.watch(on)
  }
  /** The player starts somewhere else. */
  put() {
    this.moved = this.jump = true
    this.sat = null
    this.snow.fresh()
  }

  /** Before the game works out a frame. */
  before() {
    this.game.setLifts(this.live.now(), this.jump)
    this.jump = false
  }

  /** The player's own chair, or null. */
  private mine() {
    const { chair, lift } = this.game.hud
    if (chair < 0) return null
    const own = this.chairs[lift]?.at(this.game.uni[U.misc + 3], chair).find((c) => c.own)
    return own ? { lift, t: own.t } : null
  }

  /** After it, `ms` later than the last one. `riding` is off for a frame that nobody rode. */
  after(ms: number, riding: boolean) {
    const now = this.live.now(),
      { game } = this,
      mine = this.mine()
    this.others.step(now, ms, game.uni[U.misc + 3], mine)
    const { x, z } = game.hud
    this.crowd.puffs = this.snow.step(this.others, now, ms, x, z, LEVELS[this.renderer.level].spray)
    this.tags.step(game.uni)
    if (!riding) return
    this.here()
    const { hud, uni } = game,
      board = U.rider + 192,
      at = [0, 1, 2].map((i) => uni[U.org + i] + uni[board + i * 4 + 3])
    if (hud.chair >= 0) {
      if (!mine) return
      const every = this.map.lifts[mine.lift].every * 1000,
        departed = Math.round((now - mine.t * 1000) / every) * every,
        { sat } = this
      if (sat?.lift === mine.lift && sat.departed === departed && now - sat.at < CHAIR_MS) return
      this.sat = { lift: mine.lift, departed, at: now }
      this.live.chair(mine.lift, departed, at)
      return
    }
    this.sat = null
    if (now < this.due && this.due - now <= POSE_MS) return
    // Even steps, unless a frame took longer than one.
    this.due = Math.max(this.due + POSE_MS, now + POSE_MS / 2)
    if (this.due > now + POSE_MS) this.due = now + POSE_MS
    this.live.pose({
      time: low(Math.round(now)),
      flags: (this.moved ? MOVED : 0) | (hud.air > 0 ? FLYING : 0) | (hud.tumble > 0 ? FALLING : 0),
      at,
      pose: pack(uni, U.rider),
    })
    this.moved = false
  }

  /** A frame of the view from above, where the ride stands still. */
  idle(ms: number) {
    this.others.step(this.live.now(), ms, this.game.uni[U.misc + 3], null)
  }
}
