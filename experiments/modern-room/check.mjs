import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu']})
try{
 const page=await browser.newPage({viewport:{width:1920,height:1080}})
 const errors=[],requests=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(['error','warning'].includes(m.type()))errors.push(m.text())})
 page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())})
 async function open(p){
   await page.goto(pathToFileURL('dist/Arcade.html').href+p)
   await page.waitForSelector('[data-state]')
 }
 const status=()=>page.locator('canvas').evaluate(el=>el.dataset.state.split(',').map(Number))
 const wait=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1)))))
 async function key(k){await page.keyboard.press(k);await wait()}
 const hashes=new Set()
 await open('?still&clean&empty')
 for(let i=0;i<4;i++){
   await key(String(i+1));assert.equal((await status())[1],i)
   const shot=await page.screenshot({path:'dist/'+['Day','Amber','Moon','Rose'][i]+'.png'})
   hashes.add(createHash('sha256').update(shot).digest('hex'))
 }
 assert.equal(hashes.size,4)
 await key('1')
 await key('l');assert.equal((await status())[7],0)
 const flat=await page.screenshot({path:'dist/Base.png'})
 assert(!hashes.has(createHash('sha256').update(flat).digest('hex')))
 await key('l')
 assert.equal((await status())[7],1)
 await key('h')
 const range=page.locator('input')
 await range.focus();await key('End')
 assert.equal((await status())[8],60)
 await key('Home');assert.equal((await status())[8],8)
 await range.fill('42');await wait()
 await key('h');assert.equal((await status())[8],42)
 const high=await page.screenshot({path:'dist/High.png'})
 assert(!hashes.has(createHash('sha256').update(high).digest('hex')))
 await key('h');await range.fill('13');await key('h')
 await key('m');assert.equal((await status())[2],1)
 const withFigure=await page.screenshot({path:'dist/Scale.png'})
 assert(!hashes.has(createHash('sha256').update(withFigure).digest('hex')))
 await key('v');assert.equal((await status())[0],1)
 await key('m');await page.screenshot({path:'dist/Wide.png'})
 await key('v');assert.equal((await status())[0],2)
 await key('v');assert.equal((await status())[0],0)
 await page.setViewportSize({width:3840,height:2160});await wait()
 await page.screenshot({path:'dist/Coast-4K.png'})
 await page.setViewportSize({width:1920,height:1080})
 await open('')
 const first=await status()
 await page.keyboard.down('w');await page.waitForTimeout(450);await page.keyboard.up('w')
 assert((await status())[6]<first[6])
 await page.mouse.move(430,340);await page.mouse.down();await page.mouse.move(669,390,{steps:6});await page.mouse.up()
 await page.mouse.wheel(0,-150);await wait()
 assert.notEqual(first[3],(await status())[3]);assert.notEqual(first[4],(await status())[4])
 await key('r');assert.deepEqual(await status(),first)
 await page.locator('#actor').click();await wait();assert.equal((await status())[2],0)
 await page.locator('#actor').click();await wait()
 await page.locator('#help').click();assert(await page.locator('aside').isVisible())
 await key('Escape');await key('h')
 const stats=await page.evaluate(async()=>{
   const c=document.querySelector('canvas'),gl=c.getContext('webgl2')
   const renderer=gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
   const frames=[],next=()=>new Promise(r=>requestAnimationFrame(r))
   let last=await next()
   for(let i=0;i<150;i++){
     const time=await next()
     if(i>=30)frames.push(time-last)
     last=time
   }
   frames.sort((a,b)=>a-b)
   return {renderer,viewport:[innerWidth,innerHeight],buffer:[c.width,c.height],samples:gl.getParameter(gl.SAMPLES),
      calls:+c.dataset.calls,triangles:+c.dataset.triangles,frames:frames.length,p50ms:+frames[59].toFixed(2),
      p95ms:+frames[113].toFixed(2),meanFPS:+(120000/frames.reduce((a,b)=>a+b,0)).toFixed(1)}
 })
 await key('h')
 await page.setViewportSize({width:390,height:844});await wait()
 assert(await page.locator('nav button').evaluateAll(bs=>bs.every(el=>el.getBoundingClientRect().right<=innerWidth)))
 await page.screenshot({path:'dist/small.png'})
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[])
 const info={sameCameraLighting:'passed',elevationRange:[8,60],browser:browser.version(),...stats,controls:'passed',distinctPalettes:hashes.size,errors,requests}
 console.log(info);writeFileSync('dist/report.json',JSON.stringify(info,null,2))
}finally{await browser.close()}
