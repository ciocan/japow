// A real clock and a real local database. A ticket must have been out for as long
// as the ride. Accelerating the clock would only test a rejection.
async page => {
  const origin='http://127.0.0.1:'+Number(globalThis.JAPOW_PORT??4173)
  const checked=[],problems=[]
  const ensure=(ok,message)=>{if(!ok)throw Error(message)}
  const press=key=>page.keyboard.press(key)
  const shot=async label=>{
    await page.evaluate(async()=>{
      const panel=document.querySelector('#board[open]')
      if(!panel)return
      await Promise.all(panel.getAnimations().map(a=>a.finished.catch(()=>{})))
      const rect=el=>el.getBoundingClientRect()
      const back=rect(panel.querySelector('#close'))
      for(const el of panel.querySelectorAll('h2,#sign,#fox-standings,#best-runs li,[role=tablist],#close')){
        const box=rect(el)
        if(box.width<=1)continue
        if(box.top<0||box.left<0||box.right>innerWidth||box.bottom>innerHeight)
          throw Error('Clipped '+(el.id||el.tagName)+' at '+innerWidth)
        if(el.id!=='close'&&box.bottom>back.top&&box.top<back.bottom&&box.right>back.left&&box.left<back.right)
          throw Error('Back overlaps '+(el.id||el.tagName)+' at '+innerWidth)
      }
    })
    await page.screenshot({path:'foxboard-'+label+'.png'})
    checked.push(label)
  }
  const screen=s=>page.waitForFunction(s=>document.getElementById('app')?.dataset.screen===s,s,{timeout:60000})
  const active=id=>page.waitForSelector(id+':focus')
  const rows=()=>page.locator('#best-runs li').allInnerTexts()
  page.on('pageerror',err=>problems.push(err.name))
  await page.setViewportSize({width:390,height:844})
  await page.goto(origin+'/')
  await screen('title')
  await press('y')
  await screen('riding')
  const run=await page.evaluate(()=>{
    const {game,input}=window.japow
    input.take=()=>{
      const h=game.hud,f=game.way.fox
      const angle=Math.atan2(f.x-h.x,h.z-f.z)-h.dir
      const turn=Math.atan2(Math.sin(angle),Math.cos(angle))
      return{steer:Math.max(-1,Math.min(1,turn*2.2)),hold:0,flags:0}
    }
    return { day:document.getElementById('fox-flock').dataset.day, active:game.way.on }
  })
  ensure(run.day&&run.active,'Missing Daily fox run')
  await page.waitForSelector('#fox-home',{timeout:540000})
  await page.waitForFunction(()=>getComputedStyle(document.getElementById('fox-home')).opacity==='1')
  await page.waitForTimeout(1600)
  const score=await page.evaluate(()=>window.japow.game.hud.score)
  ensure(score>0,'Missing daily score')
  await shot('score')
  for(const [width,height]of [[320,568],[568,280],[844,280]]){
    await page.setViewportSize({width,height})
    await page.waitForTimeout(300)
    await page.evaluate(()=>{
      const boxes=[]
      for(const el of document.querySelectorAll('#fox-home h1,#fox-home p,#fox-summary,#fox-results,#fox-home button,#fox-recap button,#full,#sound')){
        const box=el.getBoundingClientRect()
        if(!box.height)continue
        if(box.top<0||box.left<0||box.right>innerWidth||box.bottom>innerHeight)
          throw Error('Finish clipped '+(el.id||el.tagName)+' at '+innerWidth)
        for(const other of boxes)
          if(box.bottom>other.top&&box.top<other.bottom&&box.right>other.left&&box.left<other.right)
            throw Error('Finish overlaps '+(el.id||el.tagName)+' at '+innerWidth)
        boxes.push(box)
      }
    })
    await shot('score-'+width)
  }
  await page.setViewportSize({width:390,height:844})
  await press('t')
  await page.waitForSelector('#board[open]')
  await page.waitForSelector('#standing',{timeout:45000})
  ensure(/^\d+\w\w today$/.test(await page.locator('#standing').innerText()),'Daily place mixed with the season')
  await shot('asking')
  for(const [width,height]of [[320,568],[568,320],[844,390],[1440,900]]){
    await page.setViewportSize({width,height})
    await page.waitForTimeout(300)
    await shot('asking-'+width)
  }
  await page.setViewportSize({width:390,height:844})
  await press('n')
  await active('#nick')
  const name='fox '+String(Math.floor(1e6*Math.random()))
  await page.fill('#nick',name)
  await press('Enter')
  await page.waitForSelector('#best-runs [data-mine]',{timeout:45000})
  const signed=await page.locator('#best-runs [data-mine]').innerText()
  ensure(signed.includes(name)&&signed.includes(Math.floor(score).toLocaleString('en')),'Wrong rider or score')
  await active('#close')
  await page.waitForTimeout(360)
  await shot('signed')
  await press('Escape')
  await screen('count')
  await active('#top')
  for(const [w,h] of [[844,390],[1440,900]]){
    await page.setViewportSize({width:w,height:h})
    await page.waitForTimeout(650)
    await shot('count-'+w)
    await press('t')
    await page.waitForSelector('#best-runs [data-mine]')
    await shot('signed-'+w)
    await press('Escape')
    await page.waitForSelector('#board',{state:'detached'})
  }
  await page.goto(origin+'/')
  await screen('title')
  await press('t')
  await page.waitForSelector('#board[open]')
  await page.waitForFunction(()=>document.getElementById('board')?.innerText.includes('Nobody')||document.getElementById('best-runs'))
  for(const key of ['1','2']){
    await press(key)
    ensure(!(await rows()).some(s=>s.includes(name)),'Fox score on the mountain')
  }
  await press('4')
  await page.waitForSelector('#fox-standings')
  await page.waitForSelector('#best-runs')
  ensure((await rows()).some(s=>s.includes(name)),'Daily score lost on reload')
  await shot('board')
  for(const [width,height]of [[390,844],[844,390],[568,320]]){
    await page.setViewportSize({width,height})
    await page.waitForTimeout(300)
    await shot('board-'+width)
  }
  await press('Escape')
  return {checked,problems}
}
