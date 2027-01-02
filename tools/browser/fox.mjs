// A rider who steers by the fox alone, from the summit to the count and back.
async (page) => {
  const checked = [], problems = []
  const check = (ok, what) => {
    if (!ok) throw Error(what)
  }
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text())
  })
  await page.context().routeWebSocket(/^wss?:\/\/(?!localhost:4173\/)/, (socket) => {
    problems.push('unexpected live connection')
    return socket.close()
  })
  const press = (key) => page.keyboard.press(key)
  const shows = (screen) =>
    page.waitForFunction((s) => document.querySelector('#app')?.dataset.screen === s, screen, { timeout: 40000 })
  const line = () => page.locator('#fox-flock').getAttribute('data-line')
  const read = () => page.locator('#fox-birds').textContent()
  const score = () => page.locator('#fox-score').evaluate((e) => Number(e.textContent.replaceAll(',', '')))
  const ride = (stop, settle = 0, leap = false) => page.evaluate(([end, extra, spin]) => {
    const { game, renderer, step } = window.japow
    for (let i = 0; i < 60 * 285; i++) {
      const w = game.way
      if (!w.on || w.home || w.along >= end || (spin && w.fox.leap && w.fox.beat>=.4)) break
      step(1 / 60)
    }
    for (let i = 0; i < extra; i++) step(1 / 60)
    const draw = renderer.tracks
    let marks = 0
    renderer.tracks = () => {
      const first = renderer.calls
      draw()
      marks += renderer.calls - first
    }
    renderer.draw(game, 1 / 60)
    renderer.tracks = draw
    if (marks !== Number(!game.way.home)) throw Error('expected one draw for the tracks before the finish')
    if (renderer.gl.getError()) throw Error('WebGL error on the fox run')
    if (window.fell || game.hud.chair >= 0) throw Error('fell or boarded a chair')
    if (!game.way.on || (!game.way.home && !spin && game.way.along < end)) throw Error('lost the fox')
    if(spin && game.way.fox.leap!==-1)throw Error('missed the first spin')
    return game.hud.flock
  }, [stop, settle,leap])

  const sizes = [[390, 844], [844, 390], [1440, 900]]
  const shot = async (width, scene) => {
    const id = 'fox-' + width + '-' + scene
    await page.screenshot({ path: id + '.png' })
    checked.push(id)
  }
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    await page.goto('http://localhost:4173/rusutsu?fox' + (width === 390 ? '&live' : ''))
    await shows('above')
    await page.locator('#fox-start').waitFor()
    check(await page.evaluate(() => !window.japow.together && !window.japow.game.way.on && !document.querySelector('#nick')), 'expected a solo map before the start')
    check(await page.locator('#fox-lines input').count() === 17, 'missing a Rusutsu line')
    await press('Home')
    await page.waitForFunction(()=>document.querySelector('#fox-lines input')?.checked)
    check(await page.evaluate(()=>document.activeElement?.id!=='fox-lines'), 'the whole list covered the progress marks')

    await page.evaluate(async () => {
      const { BACK, GRAB, JUMP, SPIN_LEFT, SPIN_RIGHT } = await import('/src/engine/module.ts')
      const { FOX_RUNS } = await import('/src/engine/isola.ts')
      const {place, smooth} = await import('/src/engine/fox-line.ts')
      const { game, input } = window.japow
      let brake = false, grab = 0, path, bird
      // The fox can be past a bend by the time the board gets to the first bird.
      // Aim for the single bird just as the long ride in tools/fox-check does.
      window.aimAtBird = (run) => {
        const at = run.spots[0][0]
        bird = [at, ...place(smooth(run.points), at, 0)]
        return at
      }
      window.rideRolls = () => {
        path = smooth(FOX_RUNS[Number(document.getElementById('fox-flock').dataset.line) - 1].points)
        window.rolls = game.foxJumps
        return window.rolls[0]
      }
      input.take = () => {
        const h = game.hud, f = game.way.fox
        if (h.tumble > 0) window.fell = true
        const s = game.way.along
        // Only aim at the saved line during the ride with the ghost.
        // After the map the fox may choose a different line.
        let [x, z] = window.rolls ? place(path, s + 6 + h.speed * 0.35, 0) : [f.x, f.z]
        if (bird) {
          const [at, bx, bz] = bird
          if (s >= at + 6) bird = undefined
          else if (s >= at - 45 && (bx - h.x) * Math.sin(h.dir) + (h.z - bz) * Math.cos(h.dir) >= 1.9) {
            x = bx
            z = bz
          }
        }
        const turn = Math.atan2(x - h.x, h.z - z) - h.dir
        const a = Math.atan2(Math.sin(turn), Math.cos(turn))
        const lip = window.rolls?.[0] ?? Infinity
        const flat = s >= lip - 5.5 || s - window.last < 1.5
        let flick = 0
        if (s >= lip) {
          flick = JUMP | (window.rolls.length % 2 ? SPIN_RIGHT : SPIN_LEFT)
          if (window.rolls.length === 5) {
            // Keep the glove on the edge through the flip. Release before landing.
            flick |= BACK
            grab = 41
          }
          window.last = window.rolls.shift()
        }
        brake = s < lip - 9 && !flat && (!window.last || s - window.last > 20) && !h.air &&
          h.speed > (brake ? 11.2 : 12.5) && Math.abs(a) < (brake ? 0.14 : 0.08)
        const hold = brake ? 2 : grab ? 1 : 0
        if (grab) grab--
        return { steer: flat ? 0 : Math.max(-1, Math.min(1, a * 2.2)), hold, flags: brake ? GRAB : flick }
      }
    })
    await page.waitForFunction(() => getComputedStyle(document.getElementById('white')).opacity === '0')
    check((await page.locator('#fox-start').innerText()).includes('Isola Woods'), 'the map needs a clear start')
    await page.waitForTimeout(1400)
    await shot(width, 'above')
    if (width === 390) {
      // Hold a still map, try the next line, then return to the first.
      await page.emulateMedia({ reducedMotion: 'reduce' })
      const paints = () => page.evaluate(async () => {
        const { renderer } = window.japow
        const draw = renderer.above
        let n = 0
        renderer.above = function (game) { n++; draw.call(this, game) }
        for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame)
        renderer.above = draw
        return n
      })
      await paints()
      check(await paints() === 0, 'the still map kept drawing')
      const moved = await page.evaluate(async () => {
        const { game, U } = window.japow
        const before = game.uni.slice(U.view, U.view + 16)
        document.querySelectorAll('#fox-lines label')[1].click()
        for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame)
        return before.some((v, i) => v !== game.uni[U.view + i])
      })
      check(moved, 'choosing a line did not wake the map')
      await press('Home')
      await page.waitForFunction(() => document.querySelector('#fox-lines input')?.checked)
      await paints()
      await page.emulateMedia({ reducedMotion: 'no-preference' })
    }
    // The flight has left the line list, but the rider has not touched down yet.
    await page.evaluate(() => {
      window.freeRideShown = false
      const app = document.getElementById('app')
      const watch = new MutationObserver(() => {
        if (app.dataset.screen !== 'above') watch.disconnect()
        else if (document.getElementById('drop')?.offsetWidth || document.getElementById('back')?.offsetWidth)
          window.freeRideShown = true
      })
      watch.observe(app, { childList: true, subtree: true, attributeFilter: ['data-screen'] })
    })
    if (width === 390) await page.tap('#fox-start')
    else await press('Enter')
    await shows('riding')
    check(!await page.evaluate(() => window.freeRideShown), 'the free ride appeared during the flight')
    await page.waitForTimeout(430)
    check(await read() === '0', 'should start empty')
    check(await page.evaluate(()=>{
      const a=document.querySelector('.fox-arrival').getBoundingClientRect()
      const v=document.getElementById('run-speed').parentElement.getBoundingClientRect()
      return a.bottom<v.top || a.top>v.bottom || a.right<v.left || a.left>v.right
    }), 'the line name covers the speed')
    check(await page.evaluate(()=>{
      const a=document.querySelector('.fox-arrival').getBoundingClientRect()
      return [...document.querySelectorAll('#pads > div > span')].every(e=>{
        const b=e.getBoundingClientRect()
        return !b.width||a.bottom+3<b.top||a.top>b.bottom+3||a.right+3<b.left||a.left>b.right+3
      })
    }), 'the line name covers the thumb instructions')
    await shot(width, 'start')
    const current = await line()
    check(/^[1-4]$/.test(current), 'missing line number')
    // Aim at the prints themselves for the first three seconds.
    await page.evaluate(async () => {
      const { FOX_RUNS } = await import('/src/engine/isola.ts')
      const {place, smooth} = await import('/src/engine/fox-line.ts')
      const { game, input } = window.japow
      const run=FOX_RUNS[Number(document.getElementById('fox-flock').dataset.line)-1]
      const path=smooth(run.points), follow=input.take
      input.take=()=>{
        if (game.foxHold===1) {
          input.take=follow
          return follow()
        }
        const h=game.hud
        const [x,z]=place(path,game.way.along+6+.35*h.speed,0)
        const a=Math.atan2(x-h.x,h.z-z)-h.dir
        return {steer:Math.max(-1,Math.min(1,2.2*Math.atan2(Math.sin(a),Math.cos(a)))),hold:0,flags:0}
      }
    })
    await ride(26)
    await page.waitForTimeout(210)
    check(await page.evaluate(()=>{
      const stamp = document.getElementById('fox-centre')
      return /^Centre \+\d+$/.test(stamp.textContent) &&
        getComputedStyle(stamp).opacity>0 &&
        document.getElementById('fox-progress').getAttribute('stroke-dashoffset')==='0' &&
        stamp.getBoundingClientRect().left>document.getElementById('minimap').getBoundingClientRect().right
    }),'the centre bonus was missing or covered')
    await shot(width, 'centre')
    await ride(40)
    check(await score() > 0 && await page.locator('#fox-score').isVisible(), 'no score on the snow')
    check(await page.locator('#fox-line').evaluate((paw) => paw.hasAttribute('data-on')), 'no gold paw on the prints')
    await shot(width, 'prints')
    const jumps = await page.evaluate(()=>window.japow.game.foxJumps)
    check(jumps.length===5&&jumps[4]>1300,'expected five rolls')
    const lip = jumps[0]
    await ride(lip+1,0,true)
    check(/Spin(Flick left|Press J)/.test(await page.locator('#run-calls').textContent()), 'missing spin cue')
    await shot(width, 'spin')
    await ride(lip-6)
    await shot(width,'arrows')
    await ride(Math.max(205,lip+22))
    check(await page.evaluate(() => {
      const { game } = window.japow
      return document.getElementById('fox-bonus')?.textContent === '+' + game.e.jp_fox_bonus(game.hud.flock) + '%'
    }), 'the birds need to show what they add')
    check(await page.evaluate(() => {
      const row = document.getElementById('fox-flock').getBoundingClientRect()
      const score = document.getElementById('fox-score')
      const text = score.textContent
      score.textContent = '18,888'
      const big = document.getElementById('fox-flock').getBoundingClientRect()
      score.textContent = text
      const speed = document.getElementById('run-speed').parentElement.getBoundingClientRect()
      const map = document.getElementById('minimap').getBoundingClientRect()
      const sound = document.getElementById('sound').getBoundingClientRect()
      return row.height > 0 && big.left >= map.right + 4 && big.right <= sound.left - 4 &&
        (speed.top >= big.bottom + 4 || speed.left >= big.right + 4)
    }), 'the score covers the small map, speed or sound')
    await shot(width, 'trees')
    await ride(580)
    await press('Escape')
    await shows('paused')
    const kept = await read()
    check(+kept > 0, 'no birds on the way')
    check(await page.locator('#fox-tip').isVisible() && (await page.locator('#fox-tip').innerText()).includes('Isola Woods'), 'no line or scoring on pause')
    await page.waitForFunction(() => getComputedStyle(document.getElementById('run-hud')).opacity === '0')
    await shot(width, 'scoring')
    const frozen=await score()
    if(width===390)await page.tap('#fox-how')
    else await press('c')
    const guide=page.locator('#fox-help[open]')
    await guide.waitFor()
    await page.waitForTimeout(540)
    const words=await guide.innerText()
    check(words.includes('×3')&&words.includes('500 points')&&words.includes(width===390?'Flick diagonally':'I or K with J or L'), 'missing controls or points in the guide')
    check(await guide.locator('#close').isVisible(), 'no way back from the guide')
    await shot(width,'tricks')
    if(width===390)await page.tap('#fox-help #close')
    else await press('Escape')
    await guide.waitFor({state:'hidden'})
    await shows('paused')
    await page.waitForFunction(()=>document.activeElement?.id==='resume')
    check(await score()===frozen&&await read()===kept,'opening the guide changed the score')
    await press('Escape')
    await shows('riding')
    if (width === 390) {
      await press('o')
      await shows('above')
      await page.click('#back')
      await shows('riding')
      check(await read() === kept, 'pause or view from above lost the flock')
    }
    check(await page.evaluate(() => {
      const {game,step}=window.japow
      for(let i=0;i<1200;i++){
        step(1/60)
        if(game.hud.fox !== 1) return !document.getElementById('fox-line').hasAttribute('data-on')
      }
      return false
    }), 'the paw stayed gold off the prints')
    await ride(980)
    await shot(width, 'glade')
    await ride(await page.evaluate(()=>window.japow.game.way.long-24))
    await shot(width, 'finish')
    const birds = await ride(2100, 720)
    await shows('count')
    check(await page.evaluate(() => ['#pads', '#run-hud'].every((id) => !document.querySelector(id).getClientRects().length)), 'controls behind the count')
    const result = await page.evaluate(() => {
      const { game } = window.japow
      const { score } = game.hud
      const { distance, tracks, carves, tricks, accuracy } = game.foxScore()
      const rows = [...document.querySelectorAll('#fox-results dd')].map((e) => Number(e.textContent.replaceAll(',', '')))
      return { score, accuracy, rows, earned: [distance, tracks, carves, tricks] }
    })
    const total = 'Score ' + result.score.toLocaleString('en')
    check(birds > 0 && result.score > 0 && (await page.locator('#fox-home h1').textContent()) === total, 'wrong score')
    check(result.earned.join() === result.rows.join() && result.rows.reduce((a,b) => a+b, 0) === result.score, 'the score did not add up')
    const summary = await page.locator('#fox-summary').textContent()
    check(summary.includes(birds + ' birds') && summary.includes(result.accuracy + '% on track'), 'missing birds or accuracy')
    check(await page.locator('#fox-home').getAttribute('data-line') === current, 'wrong line at the finish')
    check(await page.evaluate(async (n) => {
      const {FOX_RUNS}=await import('/src/engine/isola.ts')
      const id=FOX_RUNS[Number(document.getElementById('fox-home').dataset.line)-1].id
      const { game, input } = window.japow
      return !input.active && !game.foxTracks() && game.way.home && game.hud.speed < 0.1 &&
        game.foxBirds().filter((b) => b.state === 5).length === n &&
        JSON.parse(localStorage.getItem('japow-fox-score'))[id] >= game.hud.score &&
        !localStorage.getItem('japow-fox')
    }, birds), 'the count did not settle locally')
    if (width === 390) check((await page.locator('#fox-home p').textContent()) === 'Isola Woods · New best!', 'first record missing')
    await page.waitForFunction(() => document.querySelector('#fox-home')?.getAnimations({ subtree: true }).every((a) => a.playState === 'finished'))
    await shot(width, 'count')
    const openCard = async () => {
      if(width===390)await page.tap('#fox-compare')
      else await press('c')
      await page.waitForFunction(()=>document.querySelector('#fox-card[open]')?.getAnimations().every(a=>a.playState==='finished'))
      check(await page.locator('#fox-card #close').evaluate(b=>b===document.activeElement),'keyboard left the card')
    }
    const closeCard = async () => {
      check(await page.locator('#fox-card [aria-label="Marks on this run"] > span').count()===3, 'missing marks')
      if(width===390)await page.tap('#fox-card #close')
      else await press('Escape')
      await page.locator('#fox-card').waitFor({state:'detached'})
      await shows('count')
      check(await page.evaluate(()=>document.activeElement?.id==='again'),'Enter would reopen the card')
    }
    if(width===390){
      await openCard()
      check(await page.locator('#fox-card td').count()===10, 'compared against a made up first best')
      await shot(width,'first-card')
      await closeCard()
    }
    const best = await page.evaluate(async () => {
      const {FOX_RUNS}=await import('/src/engine/isola.ts')
      const id=FOX_RUNS[Number(document.getElementById('fox-home').dataset.line)-1].id
      const {score,card}=JSON.parse(localStorage.getItem('japow-fox-ride-v1-'+id))
      return {score,card}
    })
    if (width === 390) await page.tap('#fox-look')
    else await press('o')
    await shows('above')
    // WebKit can take Escape for itself while the page fills the screen.
    if (await page.evaluate(() => !!document.fullscreenElement)) {
      await press('f')
      await page.waitForFunction(() => !document.fullscreenElement)
    }
    await press('Escape')
    await shows('count')
    check((await page.locator('#fox-home h1').textContent()) === total, 'the score changed')
    // A replay follows the previous best on this very line, even after a pause.
    if(width===390)await page.tap('#fox-ghost')
    else await press('g')
    await shows('riding')
    check(await line()===current && await page.evaluate(()=>window.japow.renderer.ghost.on),'ghost did not start on the same line')
    await page.evaluate(async({card})=>{
      const {FOX_RUNS}=await import('/src/engine/isola.ts')
      const run=FOX_RUNS[Number(document.getElementById('fox-flock').dataset.line)-1]
      if(window.japow.game.foxJumps.join()!==run.rolls[card.rolls].join())throw Error('wrong jumps for the ghost')
    },best)
    await ride(40)
    await page.evaluate(async () => {
      const {GRAB}=await import('/src/engine/module.ts')
      const {game,input,renderer,step}=window.japow
      const follow=input.take
      input.take=()=>({...follow(),hold:2,flags:GRAB})
      for(let j=0;j<90;j++){
        step(1/60)
        if(renderer.ghost.opacity>.95)break
      }
      input.take=follow
      if(renderer.ghost.opacity<.65)throw Error('the ghost did not ride ahead')
      renderer.draw(game,1/60)
      const withGhost=renderer.calls
      const opacity=renderer.ghost.opacity
      renderer.ghost.opacity=0
      renderer.draw(game,1/60)
      if(withGhost!==renderer.calls+1)throw Error('expected one draw for a visible ghost')
      renderer.ghost.opacity=opacity
      renderer.draw(game,1/60)
      if(renderer.gl.getError())throw Error('error drawing ghost')
    })
    await shot(width,'ghost')
    await press('p')
    await shows('paused')
    check(await page.locator('#fox-ghost-toggle').getAttribute('aria-pressed')==='true','no way to turn off the ghost')
    await page.waitForFunction(()=>getComputedStyle(document.getElementById('run-hud')).opacity==='0')
    await shot(width,'ghost-pause')
    if (width === 390) {
      // The shortest pause menu must fit a keyboard plugged into a phone.
      await page.setViewportSize({ width: 414, height: 320 })
      check(await page.evaluate(() => {
        const button = document.getElementById('resume')
        const key = getComputedStyle(button, '::after')
        const edge = button.getBoundingClientRect()
        const range = document.createRange()
        range.selectNodeContents(button)
        const word = range.getBoundingClientRect()
        // A key in the row shares the space with the centred words.
        const inset = key.position === 'static' ? word.left - edge.left : parseFloat(key.right)
        const gap = edge.right - inset - parseFloat(key.width) - word.right
        return key.display !== 'none' && gap >= 4 && (key.position !== 'static' || key.translate === 'none') &&
          range.getClientRects().length === 1 && edge.left >= 0 && edge.right <= innerWidth
      }), 'the Enter key covers Keep riding')
      await page.setViewportSize({ width, height })
    }
    if(width===390)await page.tap('#fox-ghost-toggle')
    else await press('g')
    check(await page.locator('#fox-ghost-toggle').getAttribute('aria-pressed')==='false','could not hide the ghost')
    await press('r')
    await shows('riding')
    check(await line()===current && await page.evaluate(()=>!window.japow.renderer.ghost.on),'retry changed the line or ghost')
    const first = await page.evaluate(() => window.rideRolls())
    await ride(first + 18)
    check(await page.evaluate(() => {
      const { game } = window.japow
      const bar = document.getElementById('fox-chain')
      return game.hud.combo === 2 && game.hud.comboLeft > 0 && game.foxScore().tricks > 0 &&
        bar.offsetWidth > 0 && document.getElementById('fox-rate').textContent === '×2' &&
        document.getElementById('run-calls').textContent.includes('Backflip 180')
    }), 'the first flip, spin and grab should start the clock at double points')
    await shot(width, 'linked')
    await ride(2100,720)
    await shows('count')
    check(await page.locator('#fox-ghost').isVisible(), 'the second ride lost the best')
    await openCard()
    await page.evaluate(({score,card})=>{
      const {game}=window.japow
      const {distance,tracks,carves,tricks,sections,centre,lost}=game.foxScore()
      if(!tricks||window.rolls.length) throw Error('missed the spin')
      const parse=(e)=>Number(e.textContent.replaceAll(',','').replace('−','-'))
      const sum=[...document.querySelectorAll('#fox-card h2 > *')].map(parse)
      if(sum[0]!==game.hud.score||sum[1]!==game.hud.score-score)throw Error('wrong lead on the scorecard')
      const rows=[...document.querySelectorAll('#fox-card tbody tr')]
      const [d,t,c,k]=card.points
      const then=[...card.sections,d,t-card.centre,card.centre,c,k,-card.lost], now=[...sections,distance,tracks-centre,centre,carves,tricks,-lost]
      if(rows.length!==10||sections.reduce((a,b)=>a+b,0)!==game.hud.score)throw Error('wrong section total')
      for(const [i,row] of rows.entries()){
        const cells=[...row.querySelectorAll('td')].map(parse)
        if(cells.join()!==[now[i],then[i],now[i]-then[i]].join())throw Error('wrong scorecard row '+i)
      }
      delete window.rolls
      delete window.last
    },best)
    await shot(width,'compare')
    await closeCard()
    // Miss the first turn and brake. The guide should point the way back until it comes into view.
    if (width === 390) {
      // The first bend on Isola is always to the left. The suggested line can start either way.
      const saved = await page.evaluate(() => window.japow.game.foxJumps.join())
      await page.tap('#fox-retry')
      await shows('riding')
      check(await line() === current && await page.evaluate(() => window.japow.game.foxJumps.join()) === saved, 'retry changed the tracks')
      await page.evaluate(async () => {
        const { GRAB } = await import('/src/engine/module.ts')
        const { input, step } = window.japow
        window.follow = input.take
        input.take = () => ({ steer: 1, hold: 0, flags: 0 })
        for (let i = 0; i < 65; i++) step(1 / 60)
        input.take = () => ({ steer: 0, hold: 2, flags: GRAB })
        for (let i = 0; i < 136; i++) step(1 / 60)
      })
      const hint = page.locator('#fox-hint')
      check(await hint.isVisible() && (await hint.textContent()).includes('←'), 'missed turn to the left')
      await page.waitForTimeout(510)
      await shot(width, 'lost')
      await page.setViewportSize({ width: 568, height: 280 })
      check(await hint.evaluate((tip) => {
        const speed = document.getElementById('run-speed').getBoundingClientRect()
        return tip.getBoundingClientRect().top > speed.bottom + 4
      }), 'the hint covers the speed in landscape')
      await shot(width, 'short')
      await page.evaluate(async () => {
        const { E } = await import('/src/engine/module.ts')
        window.japow.hud.event([E.bird, 1, 3, 0])
      })
      await page.waitForTimeout(360)
      check(await page.locator('#run-calls > div').evaluate((reward) => {
        const box = reward.getBoundingClientRect()
        return getComputedStyle(reward).visibility === 'visible' &&
          box.bottom + 5 < document.getElementById('fox-hint').getBoundingClientRect().top &&
          box.left > document.getElementById('fox-flock').getBoundingClientRect().right &&
          box.right < document.getElementById('run-speed').getBoundingClientRect().left
      }), 'the bird for a carve and the way back have to fit together')
      await page.setViewportSize({ width, height })
      await page.evaluate(() => {
        const { input, step } = window.japow
        input.take = window.follow
        for (let i = 0; i < 230; i++) step(1 / 60)
      })
      check(!await hint.isVisible(), 'the hint stayed over the guide')
      await press('p')
      await shows('paused')
      await press('r')
      await shows('riding')
      await ride(2200,720)
      await shows('count')
    }
    const offered = (await page.locator('#again span').first().innerText()).split(' · ')[0]
    if (width === 390) await page.tap('#again')
    else await press('Enter')
    await shows('riding')
    check(await read() === '0' && await score() < 30 && await page.evaluate(() => window.japow.game.way.waiting === 30), 'could not go again')
    check(await line()!==current,'Again repeated a line')
    check((await page.locator('.fox-arrival').textContent()).trim()===offered,'the next line was not the one offered')
    await press('o')
    await shows('above')
    if (width === 390) {
      await page.waitForTimeout(2000)
      await page.touchscreen.tap(width / 2, height / 2)
    } else {
      await press('Tab')
      await press('ArrowDown')
      await press('Enter')
    }
    await shows('riding')
    check(await page.evaluate(() => {
      const { game } = window.japow
      return !game.way.on && !game.way.waiting && !game.hud.flock && !game.hud.score && !document.querySelector('#fox-birds, #fox-score')
    }), 'the map should start a free ride')
    // Going too far or taking a chair should not force a reload for another go.
    if (width === 390) await page.tap('#pause')
    else await press('p')
    await shows('paused')
    check(!await page.locator('#fox-tip').isVisible(), 'the free ride promises points')
    check(await page.locator('#retry').isVisible(), 'no way back to the fox from a free ride')
    await page.waitForFunction(() => getComputedStyle(document.getElementById('run-hud')).opacity === '0')
    await shot(width, 'pause')
    if (width === 390) await page.tap('#retry')
    else await press('r')
    await shows('riding')
    check(await read() === '0' && await page.evaluate(() => window.japow.game.way.waiting === 30), 'the fox did not come back')
    if (width === 390) {
      const retry = await line()
      const before = await page.evaluate(() => window.japow.game.foxJumps.join())
      const firstBird = await page.evaluate(async (id) => {
        const { runs } = await import('/src/engine/fox-rusutsu.ts')
        return window.aimAtBird(runs[Number(id) - 1])
      }, retry)
      await ride(firstBird + 10)
      await press('p')
      await shows('paused')
      check(+await read() > 0, 'expected a bird before starting over')
      await press('r')
      await shows('riding')
      check(await read() === '0', 'kept a bird when starting over from pause')
      check(await line() === retry, 'Start over changed the line')
      check(await page.evaluate(() => window.japow.game.foxJumps.join()) === before, 'Start over moved the jumps')
    }
  }
  // The title can move to either mountain. A resort keeps the rider on its own slopes.
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    const map = width === 844
    await page.goto(map ? 'http://localhost:4173/rusutsu' : 'http://localhost:4173/')
    await shows(map ? 'above' : 'title')
    await page.waitForTimeout(620)
    check(await page.locator('#fox-go').isVisible(), 'no button for a fox run')
    check(await page.locator(map ? '#drop' : '#go').isVisible(), 'lost the ordinary drop')
    await shot(width, 'menu')
    if (width === 390) await page.tap('#fox-go')
    else await press('x')
    await shows('riding')
    await page.waitForTimeout(400)
    check(await page.evaluate(() => {
      const { game, together } = window.japow
      const { fox, on, waiting } = game.way
      return !together && on && waiting === 30 && game.way.along < 5 &&
        Math.hypot(game.hud.x - fox.x, game.hud.z - fox.z) < 6
    }), 'the button did not land beside the fox')
    await shot(width, 'summit')
    // The title link opens a new document. Its first turn should wake
    // the same snow and wind as dropping in from the map.
    if (width === 390) await page.touchscreen.tap(Math.round(width * 0.22), Math.round(height * 0.8))
    else await press('ArrowLeft')
    await page.waitForFunction(() => window.japow.sound.ctx?.state === 'running', null, { timeout: 4000 })
    // A chain includes the shallow turns too. Only the bird event knows
    // when three clean turns have earned a bird.
    const calls = await page.evaluate(async () => {
      const { E } = await import('/src/engine/module.ts')
      const { hud } = window.japow
      const note = (code, a, b = 0, points = 0) => {
        hud.event([code, a, b, points])
        return document.getElementById('run-calls').textContent
      }
      // Look at both the pop and the fade. A rising call can cover a map button
      // or the speed even though the same words fit while they stand still.
      const reward = () => {
        const text = note(E.bird, 2, 3)
        const call = document.querySelector('#run-calls > div')
        const animation = call.getAnimations()[0]
        const speed = document.getElementById('run-speed').parentElement.getBoundingClientRect()
        const map = document.getElementById('map').getBoundingClientRect()
        for (const ms of [180, 1250]) {
          if (animation) animation.currentTime = ms
          const box = call.getBoundingClientRect()
          if (box.top < Math.max(map.bottom, speed.bottom) + 3) throw Error('the reward covers a control or the speed')
        }
        return text
      }
      const release = () => {
        note(E.foxGrab, 3)
        const cue = document.querySelector('#run-calls > div')
        const animation = cue.getAnimations()[0]
        if (animation) animation.currentTime = 0
        return Number(getComputedStyle(cue).opacity)
      }
      return [
        note(E.carve, 3, 0.63),
        note(E.bird, 1),
        note(E.carve, 2, 0.9, 62),
        note(E.trick, 1, 0, 50),
        note(E.carve, 3, 0.9, 75),
        reward(),
        note(E.crash, 1),
        note(E.crash, 3, 0, -1200),
        note(E.crash, 0, 0, -500),
        note(E.foxOut, 0),
        release(),
      ]
    })
    check(!calls[0] && !calls[1], 'a shallow turn or a pickup looked like a clean carve')
    check(calls[2] === 'Clean carve+62' && calls[3].endsWith('+50'), 'a move needs to show its points')
    check(calls[5] === '3 clean carves+75 · 1 bird', 'the third clean carve earns points and a bird')
    check(calls[6] === '1 bird flew ahead' && calls[7] === '3 birds flew ahead−1,200', 'wrong number of birds flew ahead')
    check(calls[8] === 'Fall−500', 'a fall without birds still costs points')
    check(calls[9] === 'Free ride', 'no word when leaving the run')
    check(calls[10] === 1, 'the rider needs the release cue on the first frame')
  }
  return { checked, problems }
}
