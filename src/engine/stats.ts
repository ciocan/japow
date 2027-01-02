// The stats as the page and the server both see them: what is counted about how the game is used. One Event is one
// thing that happened on one page. Names, addresses and places on a mountain never go in here.

import { BOARD_TABS, type Device } from './board'

export const GROUP_DOORS = ['group-create', 'group-join'] as const
export const FOX_RESORTS = ['fox-rusutsu', 'fox-hirafu'] as const

/** Every button that is counted, by its ID on the page. tests/stats.test.ts finds the ones that are missing. */
export const BUTTONS = [
  'about-link',
  'above',
  'again',
  'back',
  'cancel-setup',
  'close',
  'copy-frames',
  'daily',
  'dev-open',
  'drop',
  'fox-compare',
  'fox-ghost',
  'fox-ghost-toggle',
  'fox-go',
  'fox-how',
  'fox-today',
  ...FOX_RESORTS,
  'fox-list',
  'fox-lines',
  'fox-choose',
  'fox-back',
  'fox-free',
  'fox-switch',
  'fox-start',
  'fox-race',
  'fox-retry',
  'fox-look',
  'friends-link',
  ...GROUP_DOORS,
  'group-share',
  'group-copy',
  'group-line',
  'group-leave',
  'group-back',
  'group-reload',
  'group-ready',
  'group-start',
  'group-stop',
  'group-next',
  'group-again',
  'group-new',
  'full',
  'go',
  'how-to-ride',
  'leave',
  'map',
  'other',
  'pause',
  'places',
  'play',
  'practice-link',
  'real',
  'repo',
  'resume',
  'retry',
  'retry-scores',
  'save',
  'season-scores',
  'setup',
  'share',
  'skip',
  'sound',
  ...BOARD_TABS,
  'toggle-fps',
  'top',
  'updates-link',
  'use-setup',
  'vibration',
] as const
export type Button = (typeof BUTTONS)[number]

/** Why the game could not go on: no WebGL2, no map of the resort, anything else, or the graphics were taken away. */
export const TROUBLES = ['webgl', 'map', 'start', 'graphics'] as const
export type Trouble = (typeof TROUBLES)[number]

/** What a page can be shown in. src/engine/browser.ts tells them apart. */
export const BROWSERS = ['Chrome', 'Safari', 'Firefox', 'Edge', 'Samsung', 'Opera', 'other'] as const
export type Browser = (typeof BROWSERS)[number]
export const MACHINES = ['iPhone', 'iPad', 'Android', 'Windows', 'Mac', 'ChromeOS', 'Linux', 'other'] as const
export type Machine = (typeof MACHINES)[number]

/** What happened. A ride on a resort has no end, so there it is only ever a quit. */
export type What = 'open' | 'start' | 'end' | 'quit' | 'press' | 'frames' | 'trouble'

export interface Event {
  event: What
  where: string // the mode, the resort or the page
  what: string // the kind of start, fall, button or trouble
  secs?: number // how long the page took to load, or how long the ride was
  nth?: number // which page, run or finished run of the visit it is
  metres?: number
  score?: number
  fps?: number
  level?: number // the step in QUALITY in game/timing.blood that it ended on. 0 is full detail
  // Only with the frame rate and with trouble, where they say what to repair.
  browser?: Browser
  version?: string
  machine?: Machine
}

/** What one page sends at once. */
export interface Batch {
  id: string
  device: Device
  pass: string | null // from src/engine/pass.ts
  events: Event[]
}
export const MOST = 20 // events in a batch
