import { useEffect, useSyncExternalStore } from 'react'
import { typing } from '../engine/input'
import { SMALL } from './small-button'

/** How this browser fills the whole screen: 'now', or only from an 'icon' on the home screen. Null when it cannot, or
 *  when the game was started from such an icon and fills it already. */
export type Way = 'now' | 'icon' | null

function find(): Way {
  if (document.fullscreenElement) return 'now'
  if (matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches) return null
  // An iPhone has no full screen for pages, in any browser. An iPad has one that a swipe down closes, and here that is
  // the brake. An iPad says that it is a Mac, and no Mac has a touch screen.
  if (/iPhone|iPad|iPod/.test(navigator.userAgent)) return 'icon'
  if (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) return 'icon'
  return document.fullscreenEnabled ? 'now' : null
}

let way: Way | undefined
/** Found once, because a browser says other things while the full screen opens and closes. */
const known = () => (way === undefined ? (way = find()) : way)

let declined = false, // the player has left the full screen, so rides no longer bring it back
  leaving = false // by our own button or key

const enter = () => document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {})

/** Fill the screen as a ride starts, on phones that can. The tap that started it has to be a moment ago. */
export function immerse() {
  if (declined || document.fullscreenElement || !matchMedia('(pointer: coarse)').matches) return
  if (known() === 'now') void enter()
}

function watch(change: () => void) {
  document.addEventListener('fullscreenchange', change)
  return () => document.removeEventListener('fullscreenchange', change)
}
const filled = () => document.fullscreenElement !== null

/** The full screen of the page. `onLeft` runs when the player leaves it by a swipe or by Esc, and not by the button. */
export function useFullScreen(onLeft: () => void) {
  // The page is built where there is no screen, so it starts without the button.
  const here = useSyncExternalStore(watch, known, () => null),
    on = useSyncExternalStore(watch, filled, () => false)

  useEffect(
    () =>
      watch(() => {
        // Going to another app closes it too, and that says nothing about what the player wants.
        if (!filled() && !leaving && !document.hidden) {
          declined = true
          onLeft()
        }
        leaving = false
      }),
    [onLeft],
  )
  useEffect(() => {
    if (here !== 'now') return undefined
    const key = (e: KeyboardEvent) => {
      // With Ctrl or Command it is the browser's search.
      if (e.key.toLowerCase() === 'f' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !typing(e)) toggle()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [here])
  return { way: here, on, toggle }
}

function toggle() {
  if (document.fullscreenElement) {
    declined = leaving = true
    void document.exitFullscreen()
  } else {
    declined = false
    void enter()
  }
}

const focus = (button: HTMLButtonElement | null) => button?.focus({ preventScroll: true })

/** How to do it where the browser has no full screen of its own. */
export function FromIcon({ onClose }: { onClose: () => void }) {
  return (
    <dialog
      id="from-icon"
      open
      aria-label="Full screen"
      className="panel pointer-events-auto! size-full max-h-none max-w-none animate-rise justify-center gap-5 bg-ai-deep/95 text-white short:gap-3"
    >
      <h2 className="font-pop text-[clamp(26px,8vmin,38px)] leading-none font-normal">Full screen</h2>
      <p className="w-[min(100%,340px)] text-center text-[17px] leading-snug short:w-[min(100%,560px)]">
        On an iPhone or iPad, Japow fills the screen when you start it from the home screen.
      </p>
      <ol className="flex list-decimal flex-col gap-2 pl-6 text-[17px] leading-snug font-black marker:text-yuzu">
        <li>Open your browser's Share menu</li>
        <li>Choose Add to Home Screen</li>
        <li>Start Japow from its icon</li>
      </ol>
      <button ref={focus} id="close" type="button" onClick={onClose} className={SMALL}>
        Back
      </button>
    </dialog>
  )
}
