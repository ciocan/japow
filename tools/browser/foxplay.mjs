// The same paths a phone can take in the production build. Read the actual
// line and jump positions from the local game after a button has started it.
async (page) => {
  const origin = 'http://127.0.0.1:' + Number(globalThis.JAPOW_PORT ?? 4173)
  const checked = [], problems = []
  // Inspect the destination, not a frame of the flight between two summits.
  await page.emulateMedia({ reducedMotion:'reduce' })
  const check = (v, text) => { if (!v) throw Error(text) }
  const screen = (value) => page.waitForFunction(
    s => document.querySelector('#app')?.dataset.screen === s, value, {timeout: 60000})
  const press = (key) => page.keyboard.press(key)
  const click = (id) => page.tap('#'+id)
  const shot = async (label) => {
    await page.screenshot({path: 'foxplay-'+label+'.png'})
    checked.push(label)
  }
  const photo = async (label) => {
    await page.waitForFunction(()=>getComputedStyle(document.getElementById('white')).opacity==='0')
    // Allow the overview and the pose to use the new selection before checking the picture.
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
    check(await page.evaluate(() => {
      const {renderer,game}=window.japow
      return renderer.calls>0&&renderer.tris>0&&game.uni.every(Number.isFinite)&&renderer.gl.getError()===0
    }), 'Could not draw '+label)
    await shot(label)
  }
  const where = () => page.evaluate(() => {
    const data=document.getElementById('fox-flock').dataset
    const { game }=window.japow
    return { id:data.course, day:data.day, path:data.path, jumps:game.foxJumps.join(),
      length:Math.round(game.way.long), solo:!window.japow.together&&game.way.on }
  })
  const follow = () => page.evaluate(() => {
    const {game,input,renderer,step}=window.japow
    input.take=()=>{
      const h=game.hud,f=game.way.fox
      const angle=Math.atan2(f.x-h.x,h.z-f.z)-h.dir
      const turn=Math.atan2(Math.sin(angle),Math.cos(angle))
      return {steer:Math.max(-1,Math.min(1,turn*2.2)),hold:0,flags:0}
    }
    for(let i=0;i<60*360 && game.way.on&&!game.way.home;i++) step(1/60)
    if(!game.way.home)throw Error('The fox did not reach home')
    for(let i=0;i<540;i++)step(1/60)
    renderer.draw(game,1/60)
    return game.hud.score
  })
  const menu = async (count) => {
    await screen('above')
    await page.waitForFunction(n=>document.querySelectorAll('#fox-lines input').length===n,count)
    await page.waitForFunction(()=>getComputedStyle(document.getElementById('white')).opacity==='0')
  }
  page.on('pageerror', e => problems.push(e.name))
  page.on('response', r => {
    const path=new URL(r.url()).pathname
    if(path==='/@vite/client'||path.startsWith('/resorts/checks/'))problems.push('Unexpected download')
    if(r.status()>=400&&r.url().startsWith(origin))problems.push('HTTP '+r.status())
  })
  for(const [width,height]of [[390,844],[844,390],[1440,900]]){
    const touch=width===390
    const act=(id,key)=>touch?click(id):press(key)
    await page.setViewportSize({width,height})
    await page.goto(origin+'/rusutsu')
    await screen('above')
    await act('fox-list','l')
    await menu(17)
    if(touch)await page.locator('#fox-lines label').nth(3).tap()
    else {await press('Home');for(let i=0;i<3;i++)await press('ArrowDown')}
    await page.waitForFunction(()=>document.getElementById('fox-start')?.textContent.includes('Bambi'))
    await photo(width+'-west')
    await act('fox-switch','r')
    await menu(15)
    if(touch)await page.locator('#fox-lines label').last().tap()
    else await press('End')
    await page.waitForFunction(()=>document.getElementById('fox-start')?.textContent.includes('Holiday'))
    await photo(width+'-east')
    if(touch)await page.locator('#fox-lines label').first().tap()
    else await press('Home')
    await act('fox-start','Enter')
    await screen('riding')
    const first=await where()
    check(first.solo&&first.id==='king'&&!first.day,'The wrong line started')
    await photo(width+'-start')
    const score=await follow()
    await screen('count')
    check(score>0,'Missing points')
    await photo(width+'-home')
    const next=await page.locator('#again span').first().innerText()
    await act('fox-retry','r')
    await screen('riding')
    check(JSON.stringify(await where())===JSON.stringify(first),'Retry moved the jumps or changed lines')
    await follow()
    await screen('count')
    await act('fox-choose','l')
    await menu(15)
    if(touch)await page.locator('#fox-lines label').first().tap()
    else await press('Home')
    check((await page.locator('#fox-lines label').first().innerText()).includes('✓'),'No finish mark')
    await photo(width+'-marks')
    await page.reload()
    await menu(15)
    if(touch)await page.locator('#fox-lines label').first().tap()
    else await press('Home')
    await page.locator('#fox-race').waitFor()
    await act('fox-race','g')
    await screen('riding')
    const ghost=await where()
    check(ghost.solo&&ghost.id===first.id,'Ghost changed lines')
    check(await page.evaluate(()=>window.japow.renderer.ghost?.on),'Missing saved ghost')
    await photo(width+'-ghost')
    await follow()
    await screen('count')
    const offer=await page.locator('#again span').first().innerText()
    check(next&&offer,'Missing suggested line')
    await act('again','Enter')
    await screen('riding')
    const after=await where()
    check(after.id!==first.id&&after.solo&&new URL(page.url()).pathname==='/hirafu','Wrong next resort')
    check((await page.locator('.fox-arrival').textContent())===offer.split(' · ')[0],'Wrong next line')
    await photo(width+'-next')
    await page.goto(origin+'/')
    await screen('title')
    await act('fox-today','y')
    await screen('riding')
    const shared=await where()
    check(shared.solo&&shared.day&&shared.jumps.split(',').length===5,'Missing daily ride')
    await photo(width+'-daily')
    await page.reload()
    await screen('riding')
    check(JSON.stringify(await where())===JSON.stringify(shared),'Different daily ride after reload')
  }
  return {checked,problems}
}
