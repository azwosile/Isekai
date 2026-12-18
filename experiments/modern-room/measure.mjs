import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const discrete=process.argv.includes('rtx')
const flags=discrete?['--force-high-performance-gpu','--force_high_performance_gpu','--use-angle=d3d11','--enable-features=WebGLHighPerformancePowerPreference']:[]
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu',...flags]})
const report={flags,browser:'Chrome '+browser.version(),commit:'3fdf06ec2c4d2f5cf521108a50b144e74da0d6d1',warmup:26,samplesPerMode:100}
const errors=[]
try{
 const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1})
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,400))})
 await page.context().setOffline(true)
 await page.goto(pathToFileURL('../Apartment.html').href+'?capture&clean')
 await page.waitForSelector('[data-state]')
 report.gpu=await page.evaluate(()=>{
  const {renderer,samples,imported}=window.wt
  const gl=renderer.getContext(),dbg=gl.getExtension('WEBGL_debug_renderer_info')
  return {name:dbg&&gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL),w:gl.drawingBufferWidth,h:gl.drawingBufferHeight,msaa:samples,retainedMeshes:imported,firstFrameSubmittedMs:Math.round(performance.now())}
 })
 console.log(report.gpu)
 report.runs=[]
 for(const kind of ['idle','dolly','orbit','flat']){
   const run=await page.evaluate(async kind=>{
    const {c,keys,pose,draw,setLit,renderer}=window.wt
    keys.clear();pose(0);setLit(kind!=='flat')
    const start=c.yaw
    const next=()=>new Promise(r=>requestAnimationFrame(r))
    const ms=[],calls=[],tri=[]
    let last=await next()
    for(let i=0;i<126;i++){
      if(kind==='dolly')keys.add('KeyW')
      if(kind==='orbit')c.yaw=start+.344*Math.sin(i*.048)
      draw(1/60)
      const t=await next()
      if(i>=26){ms.push(t-last);calls.push(renderer.info.render.calls);tri.push(renderer.info.render.triangles)}
      last=t
    }
    keys.clear();ms.sort((a,b)=>a-b)
    const range=xs=>[Math.min(...xs),Math.max(...xs)]
    return {kind,avgFps:+(100000/ms.reduce((a,b)=>a+b,0)).toFixed(1),p50:+ms[49].toFixed(2),p95:+ms[94].toFixed(2),max:+ms[99].toFixed(2),over33ms:ms.filter(x=>x>33.34).length,over50ms:ms.filter(x=>x>50).length,calls:range(calls),triangles:range(tri)}
   },kind)
   report.runs.push(run)
   console.log(run)
 }
 assert.deepEqual(errors,[])
 writeFileSync(discrete?'../motion-rtx.json':'../motion.json',JSON.stringify(report,null,2))
}finally{await browser.close()}
