// The player's name, which the leaderboard and the resorts share. It stays on this device until the player sends it.

import { nickname } from './nickname'

const NAME = 'japow-name'

export function lastName() {
  try {
    return localStorage.getItem(NAME) ?? ''
  } catch {
    return ''
  }
}

export function keepName(name: string) {
  try {
    localStorage.setItem(NAME, name)
  } catch {
    /* storage can be blocked */
  }
}

/** The name to show to others, or nothing when there is none that they may see. */
export const shownName = () => nickname(lastName()).name ?? ''
