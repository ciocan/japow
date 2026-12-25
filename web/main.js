import { load, TITLE, RIDING, OVER } from './module.js'
import { Renderer, LEVELS } from './render.js'
import { Input } from './input.js'
import { Sound } from './audio.js'
import { Hud, drawLogo } from './hud.js'

const $ = (id) => document.getElementById(id)
const trouble = (text) => { $('trouble').textContent = text; $('trouble').hidden = false }

/** Lowers detail when frames run long, and leaves it alone when lowering it does not help. */
class Governor {
  constructor(renderer) { this.r = renderer; this.reset(); this.fixed = false; this.start = 0 }
  reset() { this.sum = 0; this.n = 0; this.skip = 45 }
  frame(ms) {
    if (this.fixed || ms > 200) return
    if (this.skip > 0) { this.skip--; return }
    this.sum += ms
    if (++this.n < 50) return
    const mean = this.sum / this.n
    this.reset()
    if (mean < 17.6) { this.before = null; return }
    if (this.before && this.r.level - this.start >= 2 && mean > this.before * 0.92) {
      // Low-power mode caps the display itself. Give the picture back and stop trying.
      this.r.level = this.start
      this.fixed = true
      this.r.resize()
      return
    }
    if (this.r.level >= LEVELS.length - 1) return
    this.before ??= mean
    this.r.level++
    this.r.resize()
  }
}

async function main() {
  const canvas = $('view')
  const [game] = await Promise.all([
    load(fetch('japow.wasm')).catch(async () => load(await (await fetch('japow.wasm')).arrayBuffer())),
    document.fonts.load('40px "Mochiy Pop One"').catch(() => {}),
  ])
  const renderer = new Renderer(canvas, game)
  const input = new Input(canvas), hud = new Hud(), sound = new Sound(game), governor = new Governor(renderer)
  drawLogo($('logo'))

  let last = 0, paused = false, ended = false, wipe = null, shown = 0

  /** Start a fresh mountain. */
  function begin(mode, seed = Math.floor(Math.random() * 1e9)) {
    game.start(seed, mode)
    for (let i = 0; i < 4000; i++) {
      const k = game.build(64)
      if (k === -2) break
      if (k >= 0) renderer.strip(k, game.stage)
    }
    renderer.freshTrail = true
    renderer.lastEye = null
    ended = false
    hud.reset()
  }

  /** Hide the cut to a new run behind a face full of snow. */
  function whiteout(then) {
    if (wipe) return
    $('white').classList.add('on')
    wipe = setTimeout(() => { then(); governor.reset(); requestAnimationFrame(() => { $('white').classList.remove('on'); wipe = null }) }, 130)
  }

  function ride() {
    sound.start()
    input.clear()
    // The name of the place gets in the way when runs last seconds, so later runs start without it.
    const go = () => { hud.screen('riding'); if (hud.runs < 5) hud.place(game.hud.zone); canvas.focus() }
    if (document.body.dataset.screen === 'title' && game.dropIn()) { hud.reset(); go() } else whiteout(() => { begin(RIDING); go() })
  }

  function pause(on) {
    if (on === paused || (on && document.body.dataset.screen !== 'riding')) return
    paused = on
    input.clear()
    hud.screen(on ? 'paused' : 'riding')
    if (on) sound.pause(); else { sound.start(); last = 0; requestAnimationFrame(frame) }
  }

  function step(dt) {
    game.build(0)
    for (let i = 0; i < 2; i++) {
      const k = game.build(2)
      if (k === -2) break
      if (k >= 0) renderer.strip(k, game.stage)
    }
    input.air = game.hud.air > 0
    const c = input.take(dt), l = LEVELS[renderer.level]
    game.frame(dt, c.steer, c.hold, c.flags, renderer.aspect, l.far, l.detail)
    const h = game.hud
    for (const e of game.events) {
      hud.event(e)
      sound.event(...e)
      if (e[0] === 6) navigator.vibrate?.([40, 30, 70])
      else if (e[0] === 2 && e[1] > 0.3) navigator.vibrate?.(18)
      else if (e[0] === 5) navigator.vibrate?.(8)
    }
    hud.frame(h, dt)
    hud.pads(input)
    sound.frame(h)
    if (h.mode === OVER && h.clock > 0.75 && !ended) { ended = true; shown = performance.now(); hud.over(h) }
    // The title rides on for ever; send it back up before the mountain gets too steep to join.
    if (h.mode === TITLE && h.metres > 1500 && document.body.dataset.screen === 'title') whiteout(() => begin(TITLE))
  }

  function frame(now) {
    if (paused) return
    requestAnimationFrame(frame)
    const ms = last ? now - last : 16.7
    last = now
    if (ms <= 0) return
    const dt = Math.min(ms, 50) / 1000
    step(dt)
    renderer.draw(game, dt)
    governor.frame(ms)
  }

  // One touch anywhere and you are riding again. The short wait saves you from a thumb that was still jumping.
  const again = () => document.body.dataset.screen === 'over' && performance.now() - shown > 320
  addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') document.body.classList.add('touched')
    if (again() && !e.target.closest('button')) ride()
  })
  $('go').addEventListener('click', ride)
  $('again').addEventListener('click', ride)
  $('resume').addEventListener('click', () => pause(false))
  $('pause').addEventListener('click', () => pause(true))
  $('sound').addEventListener('click', () => {
    const on = $('sound').getAttribute('aria-pressed') !== 'true'
    $('sound').setAttribute('aria-pressed', String(on))
    sound.toggle(on)
    sound.start()
    if (paused) sound.pause()
  })
  addEventListener('keydown', (e) => {
    if (e.repeat) return
    if (e.key === 'Escape' || e.key === 'p') pause(!paused)
    else if ((e.key === 'Enter' || e.key === ' ') && !(e.target instanceof HTMLButtonElement)) {
      const at = document.body.dataset.screen
      if (at === 'title' || again()) ride()
      else if (at === 'paused') pause(false)
    }
  })
  addEventListener('resize', () => renderer.resize())
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { pause(true); sound.pause() } else { last = 0; governor.reset(); if (!paused) sound.ctx?.resume() }
  })
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); paused = true; trouble('The graphics were reset. Reload the page to keep riding.') })

  begin(TITLE)
  hud.screen('title')
  window.japow = { game, renderer, hud, sound, input, governor, begin, step, ride, pause }
  requestAnimationFrame(frame)
}

main().catch((e) => { console.error(e); trouble(e.message.startsWith('This browser') ? `${e.message} Try an up-to-date Safari or Chrome.` : 'Japow could not start. Reload the page to try again.') })
