// Safari can return a graphics device without any of its old programs or buffers.
async (page) => {
  const checked = [], problems = []
  page.on('pageerror', e => problems.push(e.message))
  const shot = async name => {
    await page.screenshot({path: 'foxreset-' + name + '.png'})
    checked.push(name)
  }
  const screen = name => page.waitForFunction(
    name => document.getElementById('app')?.dataset.screen === name, name, {timeout: 30000})
  const reset = async (label, after, turn) => {
    await page.evaluate(async label => {
      const {renderer, game} = window.japow
      const {gl, canvas} = renderer
      const device = gl.getExtension('WEBGL_lose_context')
      if (!device) throw Error('Cannot simulate a graphics reset')
      // Safari can lose the route overlay along with the terrain, or restore it a frame later.
      const map = label.startsWith('picker') ? document.querySelector('#names canvas') : null
      const wait = async () => {
        for(let i=0;i<5;i++) await new Promise(requestAnimationFrame)
      }
      const checkLine = why => {
        const {data} = map.getContext('2d').getImageData(0,0,map.width,map.height)
        let gold = 0
        for(let i=0;i<data.length;i+=4)
          if (data[i]===255 && data[i+1]===205 && data[i+2]===72 && data[i+3]===255) gold++
        if (gold < 100) throw Error('Missing selected line '+why)
      }
      if (label.startsWith('picker')) {
        if (!map) throw Error('Missing route overlay')
        await wait()
        checkLine('before reset')
      }
      const lost = new Promise(resolve => canvas.addEventListener('webglcontextlost', resolve, {once:true}))
      device.loseContext()
      await lost
      if (map) map.getContext('2d').clearRect(0,0,map.width,map.height)
      const snow = renderer.hill?.scenery
      const state = () => {
        const {clock,score,x,z}=game.hud
        return JSON.stringify([clock,score,x,z,game.foxJumps,renderer.ghost.on])
      }
      const before = snow && state()
      window.restore = async () => {
        const ready = new Promise(resolve => canvas.addEventListener('webglcontextrestored',resolve,{once:true}))
        device.restoreContext()
        await ready
        await wait()
        if (map) {
          checkLine('after a graphics reset')
          map.getContext('2d').clearRect(0,0,map.width,map.height)
          map.dispatchEvent(new Event('contextrestored'))
          await wait()
          checkLine('after a late route overlay reset')
        }
        if (gl.isContextLost() || gl.getError()) throw Error('Bad graphics after reset')
        if (document.getElementById('trouble')) throw Error('Still asking for a reload on ' + label)
        const aspect = game.uni[window.japow.U.basis+7]
        if (Math.abs(aspect-renderer.aspect)>.001) throw Error('Stretched rider on '+label+' '+aspect+' vs '+renderer.aspect)
        if (!snow) {
          if (!gl.isProgram(renderer.p.strip.p) || !gl.isBuffer(renderer.stripV)) throw Error('Missing ground on the title')
          if (game.hud.clock <= 0 || !renderer.tris) throw Error('The title ride has not started again')
          return
        }
        if (renderer.hill.scenery !== snow) throw Error('Changed the solid trees')
        if (before !== state()) throw Error('The board moved or the line changed while recovering')
        if (!gl.isProgram(renderer.p.ground.p) || !gl.isProgram(renderer.p.paws.p)) throw Error('Missing ground or tracks')
      }
    }, label)
    await page.waitForSelector('#trouble')
    if (turn) await page.setViewportSize(turn)
    await shot(label+'-lost')
    await page.evaluate(() => window.restore())
    await screen(after)
    await shot(label+'-back')
  }
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.setViewportSize({width:430,height:775})
  await page.goto('http://localhost:4173/')
  await screen('title')
  await page.waitForFunction(()=>window.japow.game.hud.clock>0)
  await reset('title','title')
  for (const [width, height] of [[430,775],[932,320],[390,844],[844,390],[568,320],[1440,900]]) {
    await page.setViewportSize({width,height})
    const clear = await page.evaluate(() => [document.getElementById('fox-go'),document.getElementById('fox-today')].every(button => {
      const area = button.getBoundingClientRect()
      const text = document.createRange()
      text.selectNodeContents([...button.childNodes].find(n => n.nodeType===3 && n.textContent.trim()))
      const line = text.getBoundingClientRect()
      return text.getClientRects().length===1 && line.left>=area.left+2 && line.right<=area.right-2 &&
        area.left>=0 && area.right<=innerWidth && area.top>=0 && area.bottom<=innerHeight
    }))
    if (!clear) throw Error('A fox button wrapped or ran out of room on the title at ' + width)
  }
  await page.keyboard.press('x')
  await screen('riding')
  await page.waitForSelector('#fox-flock')
  await page.goto('http://localhost:4173/hirafu?fox')
  await screen('above')
  await page.waitForSelector('#fox-start')
  for (const [width,height] of [[844,390],[1440,900]]) {
    await page.setViewportSize({width,height})
    await reset('picker-'+width,'above')
  }
  await page.setViewportSize({width:390,height:844})
  await page.goto('http://localhost:4173/rusutsu?fox')
  await screen('above')
  await page.waitForSelector('#fox-start')
  await reset('picker','above')
  await page.keyboard.press('Home')
  await page.locator('#fox-start').click()
  await screen('riding')
  await page.waitForFunction(() => window.japow.game.hud.clock > 1)
  await reset('rider','paused')
  await reset('pause','paused',{width:844,height:390})
  await page.evaluate(() => {
    const {game,input}=window.japow
    input.take=()=>{
      const h=game.hud,f=game.way.fox
      const angle=Math.atan2(f.x-h.x,h.z-f.z)-h.dir
      const turn=Math.atan2(Math.sin(angle),Math.cos(angle))
      return {steer:Math.max(-1,Math.min(1,turn*2.2)),hold:0,flags:0}
    }
  })
  await page.locator('#resume').click()
  await screen('riding')
  await page.evaluate(() => {
    const {game,step}=window.japow
    for (let i=0;i<60*285 && !game.way.home;i++) step(1/60)
    if (!game.way.home || game.hud.score<=0) throw Error('Lost the ride')
  })
  await screen('count')
  await page.setViewportSize({width:1440,height:900})
  await page.waitForSelector('#fox-ghost')
  await page.keyboard.press('o')
  await screen('above')
  await reset('above','above')
  await page.keyboard.press('Escape')
  await screen('count')
  await page.locator('#fox-ghost').click()
  await screen('riding')
  await page.waitForFunction(() => window.japow.renderer.ghost.on)
  await reset('ghost','paused')
  return {checked, problems}
}
