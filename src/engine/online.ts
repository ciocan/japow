// The page's side of the leaderboard. The game never waits for any of this: with no connection it plays the same, and
// the run is not ranked.

import { beginRun, finishRun, nameRun, readBoards } from '../server/functions'
import { NOWHERE, placeIn, type Boards, type Device, type Finished } from './board'
import { inTime } from './in-time'
import type { Game } from './module'
import { pass } from './pass'
import { pack } from './recording'
import { today } from './records'

interface Current {
  ticket: Promise<string | null>
  day: string | null
  form?: Promise<FormData | null>
  answer?: Promise<Finished | null>
}

export class Online {
  private boards: Boards | null = null
  private spare: string | null = null // the ticket for the next run
  private run: Current | null = null

  constructor(
    private readonly game: Game,
    private readonly onBoards: (boards: Boards) => void,
    private readonly foxDay?: string,
  ) {
    // A Daily fox run goes straight into motion. Its date already determines the course.
    if (!foxDay) void this.ask(null)
  }

  private keep(boards: Boards) {
    this.boards = boards
    this.onBoards(boards)
  }

  /** Have `ticket` stamped and get the next one. */
  private async ask(ticket: string | null) {
    try {
      const got = await inTime(beginRun({ data: { ticket, day: this.foxDay ?? today(), fox: !!this.foxDay } }), 15_000)
      if (!got) return ticket
      this.keep(got.boards)
      if (this.foxDay) return got.next
      this.spare = got.next
      return got.stamped
    } catch {
      return ticket // it still counts without its stamp
    }
  }

  /** A run begins. Returns the mountain on its ticket, or undefined without one, when the run cannot be ranked. */
  start(day: string | null) {
    const ticket = this.spare
    this.spare = null
    const stamped = this.ask(ticket)
    this.run = ticket === null && !this.foxDay ? null : { ticket: stamped, day: this.foxDay ?? day }
    return ticket === null ? undefined : Number(ticket.split('.')[1])
  }

  /** A run has ended. Returns where it seems to stand, and what the server makes of it. */
  finish(moves: Uint8Array | null, shown: number, device: Device) {
    const { run } = this
    if (!run || !moves) return { place: NOWHERE, answer: Promise.resolve(null) }
    run.form = Promise.all([run.ticket, pack(this.game, moves)]).then(([ticket, packed]) => {
      if (ticket === null) return null
      const form = new FormData()
      form.set('ticket', ticket)
      if (this.foxDay) form.set('fox', '1')
      form.set('day', run.day ?? '')
      form.set('device', device)
      form.set('build', __BUILD__)
      form.set('shown', String(shown))
      form.set('packed', new Blob([packed]))
      return form
    })
    run.answer = this.send(run)
    return { place: placeIn(this.boards, shown, run.day), answer: run.answer }
  }

  private async send(run: Current): Promise<Finished | null> {
    try {
      const form = await run.form
      if (!form) return null
      const shown = await pass.get()
      if (shown === null) return { why: 'pass' }
      form.set('pass', shown)
      const said = await inTime(finishRun({ data: form }), 40_000)
      if (said.why === 'pass') pass.drop()
      return said
    } catch {
      return null
    }
  }

  /** Put a name to the last run. Returns what went wrong, or null and the run's id. */
  async sign(name: string): Promise<{ id: string; wrong?: undefined } | { id?: undefined; wrong: string }> {
    const { run } = this,
      lost = { wrong: 'No connection. Try again' }
    if (!run) return lost
    // The run may not have got through the first time.
    const said = await run.answer
    if (!said || said.why === 'pass') await (run.answer = this.send(run))
    const ticket = await run.ticket
    if (ticket === null) return lost
    try {
      const said = await inTime(nameRun({ data: { ticket, name } }), 15_000)
      if (said.ok) {
        await this.refresh()
        return { id: ticket.split('.')[0] }
      }
      return {
        wrong: {
          name: 'Pick another name',
          late: 'This run is no longer waiting',
          bad: 'This run could not be checked',
          busy: 'Too many tries. Wait a minute',
        }[said.why],
      }
    } catch {
      return lost
    }
  }

  /** Read the lists again. Returns false if they could not be reached. */
  async refresh() {
    try {
      const boards = await inTime(readBoards({ data: { day: this.foxDay ?? today(), fox: !!this.foxDay } }), 15_000)
      if (boards) this.keep(boards)
      return boards !== null
    } catch {
      return false
    }
  }
}
