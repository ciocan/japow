// Which browser this is and what it runs on, for the stats. The page works it out and sends three short words, so the
// whole line that a browser says about itself never reaches the server's code.

import type { Browser, Machine } from './stats'

/** Each name with what its version stands behind. Most browsers also name the ones they are built like, so the real
 *  Chrome and the real Safari come last. */
const NAMES: [Browser, RegExp][] = [
  ['Edge', /Edg(?:A|iOS)?\/([\d.]+)/],
  ['Opera', /(?:OPR|OPT)\/([\d.]+)/],
  ['Samsung', /SamsungBrowser\/([\d.]+)/],
  ['Firefox', /(?:Firefox|FxiOS)\/([\d.]+)/],
  ['Chrome', /(?:Chrome|CriOS)\/([\d.]+)/],
  ['Safari', /Version\/([\d.]+).* Safari\//],
]
const MACHINES: [Machine, RegExp][] = [
  ['iPhone', /iPhone|iPod/],
  ['iPad', /iPad/],
  ['Android', /Android/],
  ['Windows', /Windows/],
  ['Mac', /Macintosh/],
  ['ChromeOS', /CrOS/],
  ['Linux', /Linux/],
]

/** `agent` is what the browser says about itself, and `touches` how many fingers its screen can feel at once. */
export function recognise(agent: string, touches: number) {
  let browser: Browser = 'other',
    version = ''
  for (const [name, pattern] of NAMES) {
    const found = pattern.exec(agent)
    if (!found) continue
    browser = name
    // 143.0.7499.38 is one of many builds of 143. Safari changes in the second number too, as in 26.1.
    const [major, minor = '0'] = found[1].split('.')
    version = minor === '0' ? major : `${major}.${minor}`
    break
  }
  const machine = MACHINES.find(([, pattern]) => pattern.test(agent))?.[0] ?? 'other'
  // An iPad says that it is a Mac, and no Mac has a touch screen.
  return { browser, version, machine: machine === 'Mac' && touches > 1 ? ('iPad' as const) : machine }
}
