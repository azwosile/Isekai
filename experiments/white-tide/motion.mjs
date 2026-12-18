import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {writeFileSync} from 'node:fs'
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu']})
try{
 const page=await browser.newPage({viewport:{width:1920,height:1080}})
 page.on('pageerror',e=>console.error(e.message))
 page.on('console',m=>console.log(m.text().slice(0,160)))
 await page.goto(pathToFileURL('dist/Arcade.html').href+'?capture&clean')
 await page.waitForSelector('[data-state]')
 const out=await page.evaluate(async()=>{
   const {world,draw}=window
   const c=world.controls
   const next=()=>new Promise(r=>requestAnimationFrame(r))
   const result=[]
   for(const kind of ['idle','walk','orbit','base']){
     world.reset();c.lit=kind!=='base'
     const samples=[],calls=[],tris=[]
     if(kind==='walk')c.keys.add('KeyW')
     let last=await next()
     for(let i=0;i<126;i++){
       if(kind==='orbit')c.yaw=.166+.32*Math.sin(i*.029)
       draw(1/48)
       const now=await next()
       if(i>=26){
         samples.push(now-last)
         const {calls:n,triangles:m}=world.renderer.info.render
         calls.push(n);tris.push(m)
       }
       last=now
     }
     samples.sort((a,b)=>a-b)
     const range=a=>[Math.min(...a),Math.max(...a)]
     result.push({kind,meanFPS:+(100000/samples.reduce((a,b)=>a+b,0)).toFixed(1),p50:+samples[49].toFixed(2),p95:+samples[94].toFixed(2),minMs:samples[0],maxMs:samples[99],calls:range(calls),triangles:range(tris)})
   }
   return result
 })
 console.log(out)
 writeFileSync('dist/motion.json',JSON.stringify(out,null,2))
}finally{await browser.close()}
