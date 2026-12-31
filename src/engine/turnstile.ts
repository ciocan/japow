// Cloudflare Turnstile, which tells a browser from a script without asking the player anything. It is only loaded when
// a pass is needed, and it is gone from the page once it has answered, so nothing of it runs during later rides.

/** Where the site's own key works. Everywhere else the page uses Turnstile's key for tests, which always passes. */
export const HOST = 'japow.run'
/** What the check is for. The server only takes answers that name it. */
export const ACTION = 'play'

const SITE_KEY = '0x4AAAAAAHLFl0npJGm9_HRx',
  TEST_KEY = '1x00000000000000000000BB',
  SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',
  /** Turnstile tries again by itself until then. */
  PATIENCE = 20_000

/** The part of https://developers.cloudflare.com/turnstile/ that this uses. */
interface Turnstile {
  render: (box: HTMLElement, options: Record<string, unknown>) => string | undefined
  remove: (widget: string) => void
}
declare global {
  interface Window {
    turnstile?: Turnstile
  }
}

const load = () =>
  new Promise<Turnstile>((yes, no) => {
    if (window.turnstile) {
      yes(window.turnstile)
      return
    }
    const tag = document.createElement('script'),
      failed = () => {
        tag.remove() // so that the next try asks again
        no(new Error('Turnstile did not load'))
      }
    tag.src = SCRIPT
    tag.async = true
    tag.addEventListener('load', () => (window.turnstile ? yes(window.turnstile) : failed()))
    tag.addEventListener('error', failed)
    document.head.append(tag)
  })

/** Turnstile's answer for the server, or null if it does not take this browser for a real one. */
export async function solve(): Promise<string | null> {
  const turnstile = await load()
  return new Promise((done) => {
    const box = document.createElement('div')
    document.body.append(box)
    const finish = (answer: string | null) => {
      clearTimeout(late)
      done(answer)
      // Not from inside its own callback.
      setTimeout(() => {
        if (widget) turnstile.remove(widget)
        box.remove()
      })
    }
    const widget = turnstile.render(box, {
      sitekey: location.hostname === HOST ? SITE_KEY : TEST_KEY,
      action: ACTION,
      callback: finish,
      // True means that we know. Without it Turnstile writes every failure to the console.
      'error-callback': () => true,
      'unsupported-callback': () => finish(null),
    })
    const late = setTimeout(() => finish(null), PATIENCE)
  })
}
