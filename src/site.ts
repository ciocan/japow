// What a link to Japow says about it, in chats, on social sites and in search.

import card from './assets/card.jpg?url'
import wasm from './engine/japow.wasm?url'

// Start the first download while the document loads. On a trip back from a reading page the game already starts it.
export const START_GAME = [
  { children: `if(document.readyState==="loading")window.japowModule??=fetch(${JSON.stringify(wasm)})` },
]

export const ABOUT =
  'A snowboarding game about holding an edge. Lean harder to ride faster, ease off before the board lets go, and take the brave line for birds. One fall ends the run.'

export const AUTHOR = 'Radu Ciocan'

/** The day the game went live, at noon so that it is the same day nearly everywhere. */
export const PUBLISHED = '2026-12-26T12:00:00Z'

/**
 * The picture next to a link. Other sites only take a whole address. tools/browser/card.mjs makes it, and a new picture
 * gets a new name, so nobody keeps showing the old one.
 */
export const CARD = `https://japow.run${card}`
