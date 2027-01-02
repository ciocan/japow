// Riding a resort together: sends where the player is, and shows where the others are. The game loads this for a resort
// only, and without a connection it does nothing but keep the lifts on time.

import type { Friends } from './friends'
import { Crowd } from './crowd'
import type { Hill } from './hill'
import { ownJacket, JACKETS } from './jackets'
import { Live, type Listener, type Note } from './live'
import { U, type Game, type Readout } from './module'
import { shownName } from './name'
import { Others } from './others'
import type { Overview } from './overview'
import { pack } from './pose'
import type { Renderer } from './render'
import type { Resort } from './resort'
import { Snow } from './snow'
import { Tags } from './tags'
import { low } from './wire'
import { Workspace } from './resort-module'

const LIVE = 'wss://live.japow.run'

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
  private readonly detach?: () => void
  private readonly snow: Snow
  private readonly crowd: Crowd
  private readonly online: boolean
  private jump = true // the lifts' clock may, because nobody saw the last picture
  private readonly work = new Workspace()
  private readonly sender = this.work.reserve(this.work.e.jp_sender_size())

  constructor(
    resort: string,
    private readonly game: Game,
    private readonly map: Resort,
    private readonly renderer: Renderer,
    hill: Hill,
    overview: Overview | null,
    tags: HTMLElement,
    note: (n: Note) => void,
    friends?: Friends,
  ) {
    this.work.e.jp_moved(this.sender)
    const jacket = friends?.colour ?? ownJacket(),
      url = friends ? null : address(resort)
    this.others = new Others(map, game)
    this.tags = new Tags(tags, this.others, map)
    this.online = !!friends || url !== null
    const to: Listener = {
      frame: (m) => this.others.frame(m, this.live.now()),
      dots: (at) => overview?.dots(at),
      lost: () => {
        this.others.clear()
        overview?.dots([])
      },
      note,
    }
    this.live = friends?.live ?? new Live(url ?? '', jacket, shownName(), to)
    this.detach = friends?.attach(to)
    renderer.jacket = JACKETS[jacket].flat()
    renderer.crowd = this.crowd = new Crowd(renderer, this.others, hill)
    this.snow = new Snow(game, map)
  }

  start() {
    if (this.online) this.live.start()
  }
  stop() {
    if (this.detach) this.detach()
    else this.live.stop()
  }
  /** The player did something. */
  here() {
    if (this.online) this.live.here()
  }
  rename() {
    if (!this.detach) this.live.rename(shownName())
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
    this.jump = true
    this.work.e.jp_moved(this.sender)
    this.snow.fresh()
  }

  /** Before the game works out a frame. */
  before() {
    this.game.setLifts(this.live.now(), this.jump)
    this.jump = false
  }

  /** The player's own chair, or null. */
  private mine({ chair, lift }: Readout) {
    if (chair < 0) return null
    const t = this.game.aboard
    return t >= 0 ? { lift, t } : null
  }

  /** Compare the interpolated position with both lines of sight in this picture. */
  private clearView({ x, y, z }: Readout) {
    const f = this.game.uni,
      ex = f[U.eye],
      ey = f[U.eye + 1],
      ez = f[U.eye + 2],
      ox = ex + f[U.org],
      oy = ey + f[U.org + 1],
      oz = ez + f[U.org + 2]
    // The first bone of the fox is already relative to the camera origin.
    const fx = f[U.fox + 3] - ex,
      fy = f[U.fox + 7] - ey,
      fz = f[U.fox + 11] - ez
    for (const r of this.others.all.values()) {
      if (!r.here) continue
      r.opacity = this.work.e.jp_clear_view(
        x - ox,
        y - oy,
        z - oz,
        fx,
        fy,
        fz,
        r.at[0] - ox,
        r.at[1] - oy,
        r.at[2] - oz,
      )
    }
  }

  /** After it, `ms` later than the last one. `riding` is off for a frame that nobody rode. */
  after(ms: number, riding: boolean, hud: Readout) {
    const now = this.live.now(),
      { game } = this,
      mine = this.mine(hud)
    this.others.step(now, ms, game.uni[U.misc + 3], mine)
    if (this.detach) this.clearView(hud)
    const { x, z } = hud
    this.crowd.puffs = this.snow.step(this.others, now, ms, x, z, this.renderer.quality.spray)
    this.tags.step(game.uni)
    if (!riding) return
    this.here()
    const { uni } = game,
      { e } = this.work,
      flags = e.jp_send(
        this.sender,
        now,
        hud.lift,
        mine?.t ?? -1,
        mine ? this.map.lifts[mine.lift].every : 0,
        hud.air,
        hud.tumble,
      )
    if (flags === -1) return
    const at = [hud.x, hud.y, hud.z]
    if (flags === -2) this.live.chair(hud.lift, e.jp_departed(this.sender), at)
    else this.live.pose({ time: low(Math.round(now)), flags, at, pose: pack(uni, U.rider) })
  }

  /** A frame of the view from above, where the ride stands still. */
  idle(ms: number) {
    this.others.step(this.live.now(), ms, this.game.uni[U.misc + 3], null)
  }
}
