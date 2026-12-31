// Sample the actual animation clock. Never judge a phone by the
// refresh rate of the computer running this check.
async (page) => {
  const checked=[],problems=[]
  const expect=(ok,why)=>{if(!ok)problems.push(why)}
  const press=key=>page.keyboard.press(key)
  const screen=which=>page.waitForSelector('#app[data-screen='+which+']')
  const gone=id=>page.waitForSelector('#'+id,{state:'detached'})
  const read=()=>page.waitForFunction(()=>/\d+ FPS · \d+\.\d ms/.test(document.querySelector('#fps')?.textContent??''),null,{timeout:10000})
  const base='http://localhost:4173/'
  page.on('pageerror',e=>problems.push(e.message))
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{
      if(window.deny)throw Error('denied')
      window.copied=text
    }}})
  })
  const sizes=[[320,568],[360,625],[568,320],[390,699],[844,280],[390,844],[844,390],[430,932],[932,430],[430,761],[932,320],[1440,900]]
  const shot=async(label,ids)=>{
    await page.evaluate(()=>document.fonts.ready)
    await page.waitForTimeout(100)
    const {width,height}=page.viewportSize()
    const name=label+'-'+width+'x'+height
    const bad=await page.evaluate(ids=>{
      const seen=[],issues=[]
      for(const id of ids.split(' ')){
        const el=document.querySelector('#'+id)
        if(!el||!el.getClientRects().length){issues.push('missing '+id);continue}
        const b=el.getBoundingClientRect()
        if(b.width<1||b.height<1||b.x<0||b.y<0||b.right>innerWidth+0.5||b.bottom>innerHeight+0.5)
            issues.push('cut off '+id)
        if(el.matches('button')){
          if(b.height<43.99||b.width<43.99)issues.push('small '+id)
          if(!el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)))issues.push('blocked '+id)
        }
        for(const [other,q] of seen)if(b.x<q.right&&b.y<q.bottom&&b.right>q.x&&b.bottom>q.y)issues.push(id+' covers '+other)
        seen.push([id,b])
      }
      const {renderer:r}=window.japow
      if(r.gl.isContextLost()||r.gl.getError())issues.push('missing picture')
      return issues
    },ids)
    problems.push(...bad.map(x=>name+' '+x))
    await page.screenshot({path:'tools/shots/frames-'+name+'.png'})
    checked.push(name)
  }
  await page.setViewportSize({width:430,height:932})
  await page.goto(base+'?practice')
  await screen('title')
  await page.tap('#go')
  await screen('riding')
  expect(!await page.locator('#fps').count(),'on by default')
  await page.tap('#pause')
  await page.tap('#dev-open')
  await page.waitForSelector('#toggle-fps[aria-pressed=false]')
  expect(!await page.locator('#copy-frames').count(),'empty report')
  await page.tap('#toggle-fps')
  await page.waitForSelector('#toggle-fps[aria-pressed=true]')
  await page.tap('#close')
  await gone('dev')
  await page.tap('#resume')
  await read()
  await press('g')
  await gone('fps')
  await press('Control+g')
  expect(!await page.locator('#fps').count(),'browser shortcut')
  await press('g')
  await read()
  // Collect a complete window after switching the counter back on.
  await page.evaluate(() => new Promise(resolve => {
    let n=0
    const next=()=>++n===33 ? resolve() : requestAnimationFrame(next)
    requestAnimationFrame(next)
  }))
  await press('p')
  await screen('paused')
  await press('t')
  await page.waitForSelector('#frame-report')
  await press('c')
  await page.waitForFunction(()=>window.copied?.includes('triangles'))
  const summary=await page.evaluate(()=>window.copied)
  const slowest=summary.match(/Slowest 30 frames · [\d.]+ FPS/)?.[0]
  expect(slowest&&(await page.textContent('#frame-report')).includes(slowest),'missing slow stretch')
  expect(summary.startsWith('Japow · Practice')&&/\d+\.\d FPS/.test(summary)&&summary.includes('CPU averages')&&!summary.includes('http'),'wrong report')
  await press('Escape')
  await gone('dev')
  await screen('paused')
  await press('r')
  await screen('riding')
  await read()
  await page.goto(base+'?practice&dev')
  await screen('title')
  await page.tap('#go')
  await read()
  for (const [width,height] of sizes){
    await page.setViewportSize({width,height})
    await read()
    await shot('ride','fps run-speed pause sound')
    await page.tap('#pause')
    await screen('paused')
    await shot('pause','dev-open resume leave retry guide sound full')
    await page.tap('#dev-open')
    await page.waitForSelector('#frame-report')
    await page.waitForTimeout(450)
    await shot('report','frame-report toggle-fps copy-frames close')
    const report=await page.textContent('#frame-report')
    expect(report.includes('ms peak')&&report.includes('draws')&&report.includes('triangles'),'missing workload')
    await page.tap('#close')
    await gone('dev')
    await page.tap('#resume')
    await screen('riding')
  }
  await page.keyboard.down('ArrowRight')
  await screen('over')
  await page.keyboard.up('ArrowRight')
  await page.waitForTimeout(660)
  await press('t')
  await page.waitForSelector('#frame-report')
  await page.evaluate(()=>{window.deny=true})
  await page.tap('#copy-frames')
  await page.waitForSelector('#dev textarea')
  expect((await page.inputValue('#dev textarea')).includes('ms longest'),'no manual copy')
  await press('Escape')
  await gone('dev')
  await screen('over')
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height})
    await shot('end','dev-open leave again sound')
  }
  await page.goto(base+'?dev')
  await screen('title')
  await page.tap('#go')
  await screen('riding')
  await press('g')
  expect(!await page.locator('#fps').count(),'counter outside practice')
  await press('p')
  await screen('paused')
  expect(!await page.locator('#dev-open').count(),'dev mode outside practice')
  return {checked,problems}
}
