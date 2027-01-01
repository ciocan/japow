// Run this in the standalone Practice check only. The game has no
// dependency on the check and cannot send these inputs to a leaderboard.
import { PRACTICE } from '../../../src/engine/layout.gen'
import type { Game } from '../../../src/engine/module'
import type { Renderer } from '../../../src/engine/render'
import type { Input } from '../../../src/engine/input'
import { seconds, score, steering, type Frame } from './score'

type Practice = {
  game: Game
  input: Input
  renderer: Renderer
  begin: (how: number) => void
  ride: () => void
  pause: (on: boolean) => void
}

const at = (id: string) => document.getElementById(id)!
const report = at('text') as HTMLTextAreaElement
const stop = at('stop')
let close: (() => void) | null = null

function show(name: string) {
  document.body.dataset.screen = name
  for (const id of ['intro', 'running', 'result']) at(id).hidden = id !== name
}

function finished(frames: Frame[]) {
  const { whole, turns, marks, worst30, report: text } = score(frames)
  report.hidden = true
  report.value = text
  at('copy').textContent = 'Copy report'
  at('average').textContent = whole.fps
  at('gaps').textContent = whole.slow + ' of ' + whole.n + ' intervals over 25 ms'
  at('turns').textContent = turns ? turns.fps + ' FPS' : 'No samples'
  at('slow').textContent = worst30 ? worst30.fps + ' FPS' : 'No samples'
  at('peak').textContent = whole.max + ' ms'
  const top = Math.max(60, ...marks)
  at('strip').replaceChildren(
    ...marks.map((fps) => {
      const bar = document.createElement('span')
      bar.style.height = (fps * 100) / top + '%'
      if (fps < 55) bar.className = 'low'
      bar.title = fps + ' frames'
      return bar
    }),
  )
  at('scale').textContent = '0 to ' + top + ' FPS'
  show('result')
  at('average').focus()
}

function cancel(reason: string) {
  if (!close) return
  close()
  at('note').textContent = reason
  show('intro')
  at('start').focus()
}

function start() {
  if (close || document.hidden) return
  const screen = document.createElement('iframe')
  screen.title = 'Practice'
  screen.tabIndex = -1
  // Keep the stop button on top, even on phones where Practice can
  // otherwise fill the screen when it starts.
  screen.allow = "fullscreen 'none'"
  screen.inert = true
  screen.src = '/?practice&dev'
  at('note').textContent = ''
  at('clock').textContent = 'Loading'
  show('running')
  at('running').append(screen)
  stop.focus()
  const w = screen.contentWindow!
  const frames: Frame[] = []
  let tick = 0,
    boot = 0
  let undo: (() => void) | undefined
  let width = 0,
    height = 0,
    title = -1
  const timer = setTimeout(() => cancel('Practice took too long to start. Try again.'), 45000)
  close = () => {
    close = null
    clearTimeout(timer)
    cancelAnimationFrame(boot)
    w.cancelAnimationFrame(tick)
    undo?.()
    screen.remove()
  }

  function run(api: Practice, app: HTMLElement) {
    const { game: g, input, renderer: r } = api
    const take = input.take
    let deep = 0,
      begun = -1,
      previous = -1,
      remaining = -1
    undo = () => {
      input.take = take
      if (app.dataset.screen === 'riding') api.pause(true)
    }
    input.take = (dt) => {
      const current = take.call(input, dt)
      const h = g.hud
      if (h.metres >= 260) deep += dt
      current.steer = steering(g.aim(h.speed * 0.75, false), h.metres >= 260 ? deep : null)
      current.hold = current.flags = 0
      return current
    }
    function step(now: number) {
      if (!close) return
      if (begun < 0 && app.dataset.screen === 'riding') {
        // Use the same fixed Practice seed and continue after falls.
        if (!w.document.getElementById('fps')) return cancel('Dev mode did not start.')
        api.begin(PRACTICE)
        clearTimeout(timer)
        width = w.innerWidth
        height = w.innerHeight
        begun = now
      }
      if (begun >= 0 && now > previous) {
        if (app.dataset.screen !== 'riding' || r.gl.isContextLost())
          return cancel('The ride was interrupted. Try again.')
        if (width !== w.innerWidth || height !== w.innerHeight)
          return cancel('The screen changed size. Start again in this position.')
        const elapsed = now - begun
        if (frames.length) frames[frames.length - 1].ms = now - previous
        if (elapsed >= seconds * 1000) {
          close()
          finished(frames)
          return
        }
        const left = Math.ceil(seconds - elapsed / 1000)
        if (remaining !== left) {
          remaining = left
          at('clock').textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0')
        }
        previous = now
        const { speed, sink, lean, air, tumble, grind, metres } = g.hud
        frames.push({
          ms: 0,
          speed,
          sink,
          lean,
          metres,
          ground: !air && !tumble && !grind,
          level: r.level,
          detail: Math.round(r.quality.detail * 100),
          width: r.canvas.width,
          height: r.canvas.height,
          draws: r.calls,
          triangles: r.tris,
        })
      }
      tick = w.requestAnimationFrame(step)
    }
    api.ride()
    tick = w.requestAnimationFrame(step)
  }

  // Check both the address and the Practice-only controls before
  // taking any input. A redirect to a scored run must never start it.
  function wait() {
    if (!close) return
    const app = screen.contentDocument?.getElementById('app')
    if (!app || app.dataset.screen === 'loading') {
      boot = requestAnimationFrame(wait)
      return
    }
    const api = (w as Window & { japow?: Practice }).japow
    if (w.location.href !== screen.src || app.dataset.screen !== 'title')
      return cancel('Practice is unavailable. Try again.')
    // The title can appear while React is replacing the built page
    // with the controls for this address.
    if (!api || !app.querySelector('#unranked') || !app.querySelector('#opening')) {
      if (title < 0) title = performance.now()
      if (performance.now() - title > 3000) return cancel('Practice is unavailable. Try again.')
      boot = requestAnimationFrame(wait)
      return
    }
    const style = w.document.createElement('style')
    style.textContent = '#pads,#sound,#pause,#full,#leave{display:none!important}'
    w.document.head.append(style)
    run(api, app)
  }
  boot = requestAnimationFrame(wait)
}

at('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(report.value)
    at('copy').textContent = 'Copied'
  } catch {
    report.hidden = false
    report.focus()
    report.select()
    at('copy').textContent = 'Select text'
  }
})

at('start').addEventListener('click', start)
at('again').addEventListener('click', start)
stop.addEventListener('click', () => cancel('Ride stopped.'))
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') cancel('Ride stopped.')
  if (!event.repeat && event.key === 'Enter' && document.activeElement === document.body) start()
})
const leave = () => cancel('Keep the tab open for the full ride.')
document.addEventListener('visibilitychange', () => {
  if (document.hidden) leave()
})
window.addEventListener('pagehide', leave)
