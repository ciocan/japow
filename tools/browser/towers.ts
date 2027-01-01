// Try a low-speed slide, a glancing blow, a jump and a fast
// descent. Follow the board, clothing and limbs through recovery.
import assert from 'node:assert/strict'
import { mountain, rusutsu } from '../../tests/hill'
import { U, RIDER_BONES, RIDER_FLOATS } from '../../src/engine/layout.gen'
import { FALL, JUMP } from '../../src/engine/module'
import { padRadius,heightAt } from '../../src/engine/resort'
import { travel } from '../../src/engine/lift'
import { skin } from './skin'

const bones = new Float32Array(RIDER_BONES * 12)
let trials=0, hits=0, grazes=0, air=0, hard=0, rose=0
let checks=0, fastest=0, centre=Infinity, gap=Infinity, nearest='', problem=''
for (const { resort, made, ride: g } of [rusutsu, await mountain('hirafu')]) {
  assert(made)
  const model = g.body(2),{v,ix}=model
  const {first,count}=travel(model)[0]
  const used=Array.from(new Set(ix.slice(first/2,first/2+count))).map(i=>i*RIDER_FLOATS)
  for(const l of resort.lifts){
    if(l.way==='back')continue
    const radius=padRadius(l)
    const n=l.towers.length
    for(const [k,hz] of [60,120,60,30,30,60].entries()){
      const id=Math.max(1,Math.min(n-2,Math.floor((k+1)/7*n)))
      const {x,z}=l.towers[id]
      const dx=heightAt(resort,x-5,z)-heightAt(resort,x+5,z)
      const dz=heightAt(resort,x,z-5)-heightAt(resort,x,z+5)
      const a=Math.atan2(dx,-dz)
      const dist=[2.6,6,9,24,32,18][k],lean=k===1?.96:k===4?-.85:0
      const startX=x-dist*Math.sin(a)+lean*Math.cos(a), startZ=z+dist*Math.cos(a)+lean*Math.sin(a)
      g.startHill(startX,startZ,a)
      let close=Infinity,jumped=false,fell=false,over=false,back=false,speed=0,was=0
      for(let t=0;t<hz*9;t++){
        const jump=k===2&&!jumped&&was>0&&was<3.41
        if(jump)jumped=true
        g.fillHill()
        g.frame(1/hz,0,0,jump?JUMP:0,1.8,300,1)
        const h=g.hud
        if(g.onFoot||h.chair>=0)break
        was=Math.hypot(h.u-x,h.world+z)-radius
        close=Math.min(close,was)
        if(was<2.45){
          bones.set(g.uni.subarray(U.rider,U.rider+bones.length))
          const ox=g.uni[U.org]-x, oz=g.uni[U.org+2]-z
          let d=1e8
          for(const j of used){
            const sx=ox+skin(bones,v,j,0),sz=oz+skin(bones,v,j,8)
            d=Math.min(d,sx*sx+sz*sz)
          }
          checks+=used.length
          const room=Math.sqrt(d)-radius
          if(room<gap){gap=room;nearest=l.name+' tower '+id+' run '+k+' frame '+t}
          if(was<1.39){
            speed=Math.max(speed,h.speed)
            if(h.air>0&&jumped)over=true
            if(h.how===FALL.hit&&h.tumble>0)fell=true
          }
        }
        if(fell&&h.tumble<=0)back=true
        if(t>hz&&was>close+4&&(!fell||back))break
      }
      if(close<centre){centre=close;problem=l.name+' '+id+' '+k}
      if(close<.968){
        hits++
        if(lean)grazes++
        if(fell)hard++
        if(over)air++
        if(back)rose++
        fastest=Math.max(fastest,speed)
      }
      trials++
    }
  }
}
console.log(JSON.stringify({trials,hits,grazes,air,hard,rose,checks,fastest,centre,gap,nearest,problem}))
assert(centre>=.939&&gap>0)
assert(hard>=15&&rose===hard&&grazes>=20&&air>=10&&hits>trials/2&&fastest>=12)
