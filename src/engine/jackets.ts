// The 16 jackets that riders on a resort can wear, so that friends can find each other. A jacket is two colours, because
// 16 single ones are too many to tell apart, above all for somebody who is colour-blind. tests/jackets.test.ts checks
// how far apart they are.

export type Colour = readonly [r: number, g: number, b: number] // of the cloth in linear light, as in rider.ts
export type Jacket = readonly [body: Colour, shoulders: Colour]

const NAVY = [0.02, 0.032, 0.066] as const,
  CREAM = [0.7, 0.64, 0.52] as const,
  COAL = [0.026, 0.027, 0.032] as const,
  RUST = [0.5, 0.105, 0.022] as const,
  PINK = [0.62, 0.12, 0.27] as const,
  SKY = [0.1, 0.36, 0.62] as const,
  YELLOW = [0.68, 0.5, 0.03] as const,
  MINT = [0.18, 0.54, 0.36] as const

/** The first one is the jacket of the main game. The server only knows their numbers, so the order must stay. */
export const JACKETS: readonly Jacket[] = [
  [[0.56, 0.262, 0.034], NAVY],
  [COAL, PINK],
  [[0.36, 0.22, 0.56], CREAM],
  [[0.02, 0.1, 0.48], RUST],
  [[0.66, 0.6, 0.48], PINK],
  [[0.52, 0.03, 0.025], SKY],
  [SKY, RUST],
  [[0.13, 0.03, 0.24], PINK],
  [[0.2, 0.22, 0.25], COAL],
  [YELLOW, COAL],
  [[0.62, 0.13, 0.01], CREAM],
  [[0.34, 0.02, 0.1], YELLOW],
  [MINT, COAL],
  [[0.15, 0.06, 0.02], CREAM],
  [[0.01, 0.2, 0.2], MINT],
  [[0.02, 0.17, 0.045], COAL],
]

/** How a colour looks in the sun, for the page. */
export const css = (c: Colour) => `rgb(${c.map((v) => Math.round(255 * Math.min(v * 1.5, 1) ** 0.4545)).join(' ')})`

const KEPT = 'japow-jacket'

/** The player's own jacket: a random one the first time, and the same one from then on. */
export function ownJacket(random = Math.random) {
  const one = Math.floor(random() * JACKETS.length)
  try {
    const kept = localStorage.getItem(KEPT)
    if (kept !== null && JACKETS[Number(kept)]) return Number(kept)
    localStorage.setItem(KEPT, String(one))
  } catch {
    /* storage can be blocked */
  }
  return one
}
