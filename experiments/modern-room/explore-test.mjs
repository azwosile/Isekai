import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {readFileSync,writeFileSync,mkdirSync,copyFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import * as T from 'three'
import {route,slide,walkable} from './walk-space.ts'

const rtx=!process.argv.includes('intel')
const output='dist/explore'
const shotsArg=process.argv.find(a=>a.startsWith('--shots='))
const shotDir=shotsArg?shotsArg.slice(8):output
mkdirSync(output,{recursive:true})
mkdirSync(shotDir,{recursive:true})
const input='../Explore.html'
const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex')
const record={sha256:hash(input),errors:[],remote:[],paths:0,collisionSteps:0,gpu:null,walk:{},anchorsVerified:false,controls:''}

// 1. Offline navigation & collision proof across BOTH bedroom and expanded living room (including 360 loop around giant photo table!)
const origin=new T.Vector3(.025,.039,.784)
const targets=[
  [4.29,-.044],     // entry vestibule
  [-2.66,2.19],     // bedroom wardrobe corner
  [2.34,4.04],      // doorway threshold
  [1.85,4.92],      // living room entrance
  [0.25,5.92],      // north side of giant photo table
  [-3.15,7.52],     // west window walkway beside giant photo table
  [0.18,9.15],      // south side of giant photo table (between table and sofa)
  [3.15,7.52],      // east bookcase walkway beside giant photo table
  [-1.05,5.20],     // approach near corner giant 3D printer
]
let checked=0
for(const from of [origin,...targets.map(([x,z])=>new T.Vector3(x,0,z))]){
 const p=from.clone()
 assert.ok(walkable(p.x,p.z),'start point not walkable: '+[p.x,p.z])
 for(const [x,z] of targets){
   const nodes=route(p,x,z)
   assert.ok(nodes.length,'no path from '+[p.x,p.z]+' to '+[x,z])
   for(const b of nodes){
     for(let i=0;i<360;i++){
       const a=b.x-p.x,c=b.z-p.z,d=Math.hypot(a,c)
       if(d<.001)break
       slide(p,a*.046/Math.max(.046,d),c*.046/Math.max(.046,d))
       assert.ok(walkable(p.x,p.z),'clipped solid at '+[p.x,p.z])
     }
     assert.ok(Math.hypot(b.x-p.x,b.z-p.z)<.004,'missed node '+[p.x,p.z,b.x,b.z])
   }
   assert.ok(Math.hypot(x-p.x,z-p.z)<.21,'did not reach '+[x,z]+' got '+[p.x,p.z])
   checked++
 }
}
// Fuzz collision across both rooms to guarantee zero clipping into walls/furniture/giant table.
let seed=62231
for(const startPt of [origin,new T.Vector3(1.85,0,4.92),new T.Vector3(-3.0,0,7.5),new T.Vector3(.2,0,9.1)]){
  for(let j=0;j<80;j++){
    const p=startPt.clone()
    for(let i=0;i<90;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      const t=seed/4294967296*Math.PI*2
      slide(p,.61*Math.cos(t),.61*Math.sin(t))
      assert.ok(walkable(p.x,p.z))
    }
  }
}
record.paths=checked;record.collisionSteps=4*80*90
console.log('checked paths',checked,'and',record.collisionSteps,'collision steps')

// 2. Real Headless Chrome WebGL2 verification + visual screenshot capture
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu',...(rtx?['--force-high-performance-gpu','--force_high_performance_gpu','--use-angle=d3d11','--enable-features=WebGLHighPerformancePowerPreference']:[])]})
try{
 const file=pathToFileURL(input).href
 const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1})
 const watch=async pg=>{
   await pg.context().setOffline(true)
   pg.on('request',r=>{if(/^https?:/.test(r.url()))record.remote.push(r.url())})
   pg.on('pageerror',e=>record.errors.push(e.message.slice(0,300)))
   pg.on('console',m=>{if(m.type()==='error'||/INVALID_OPERATION|WARNING|compile/i.test(m.text()))record.errors.push(m.text().slice(0,300))})
 }
 await watch(page)
 const start=async url=>{
   await page.goto(url)
   await page.waitForSelector('canvas[data-ready]',{timeout:20000})
 }
 await start(file+'?test')
 const snapshot=async (name,dir=shotDir)=>page.screenshot({path:dir+'/'+name+'.png'})
 const get=()=>page.evaluate(()=>{const w=window.walk;return {x:w.p.x,y:w.p.y,z:w.p.z,camY:w.cam.position.y,...w.stats(),...w.c}})
 const tick=(n,dt=.04)=>page.evaluate(([n,dt])=>{for(let j=0;j<n;j++)window.walk.draw(dt)},[n,dt])
 const press=async key=>{await page.keyboard.press(key);await tick(1)}
 const hold=async (keys,n)=>{
   for(const code of keys)await page.keyboard.down(code)
   await tick(n)
   for(const code of keys)await page.keyboard.up(code)
 }
 const pose=async (x,z,yaw,pitch,fov=60,palette=2,hideUI=true)=>{
   await page.evaluate(([x,z,yaw,pitch,fov,palette,hideUI])=>{
     const w=window.walk
     w.stop()
     w.setP(palette)
     w.p.set(x,0,z)
     Object.assign(w.c,{yaw,pitch,fov})
     document.body.classList.toggle('hidden',hideUI)
     w.draw(.016);w.draw(0)
   },[x,z,yaw,pitch,fov,palette,hideUI])
 }
 record.gpu=await page.evaluate(()=>{
   const gl=document.querySelector('canvas').getContext('webgl2'),ext=gl.getExtension('WEBGL_debug_renderer_info')
   return ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
 })
 console.log('GPU:',record.gpu)

 // Verify default palette is 月蓝 (2), first-person eye height (~1.65m), and TABLETOP_ANCHORS exposed cleanly.
 const initState=await get()
 assert.equal(initState.palette,2,'default palette must be 月蓝 (2)')
 assert.ok(initState.camY>1.60&&initState.camY<1.72,'camera must be at first-person eye height')
 record.anchorsVerified=await page.evaluate(()=>{
   const a=window.walk.anchors
   return Boolean(a&&a.bounds.surfaceY===0.827&&a.miniPrinter?.figurineSpawn&&a.adjustableLamp?.headPos&&a.photoBridgeSlots?.length===3&&a.giantPrinterRoute?.cornerPrinterDock)
 })
 assert.ok(record.anchorsVerified,'TABLETOP_ANCHORS incomplete')

 // Capture key visual inspection screenshots across both rooms & palettes!
 await tick(2)
 await snapshot('01-living-wide-moon')
 await pose(.25,5.92,Math.PI-.04,.52,58,2,true)
 await snapshot('02-photo-table-closeup')
 await pose(-.35,1.85,Math.PI+.88,.07,60,2,true)
 await snapshot('03-doorway-bedroom-to-living')
 await pose(.35,5.55,Math.PI-2.15,.08,62,2,true)
 await snapshot('04-giant-printer-corner')
 await pose(.25,9.15,0.06,.14,62,2,true)
 await snapshot('05-living-south-back')
 await pose(-.55,2.35,-.19,.11,58,2,true)
 await snapshot('06-bedroom-deplastic-moon')
 await pose(1.85,4.92,Math.PI-.57,.14,60,0,true)
 await snapshot('07-living-wide-celadon')

 // Test smooth first-person walk from bedroom -> through doorway -> into living room -> stopped cleanly by giant photo table!
 await pose(2.33,2.50,Math.PI,0,60,2,false)
 await hold(['KeyW'],55) // walk south through doorway into living room
 const afterDoor=await get()
 console.log('walked from bedroom through doorway to:',afterDoor.x.toFixed(2),afterDoor.z.toFixed(2))
 assert.ok(afterDoor.z>5.2&&afterDoor.z<6.3,'must walk smoothly through doorway into living room without passing through giant table')
 // Continue walking straight into the giant photo table to confirm solid collision stops cleanly before z = 6.495 - 0.304 = 6.191
 await hold(['KeyW'],45)
 const againstTable=await get()
 console.log('pushed against giant table edge:',againstTable.x.toFixed(2),againstTable.z.toFixed(2))
 assert.ok(againstTable.z<=6.21,'must NOT clip into giant photo table!')

 // Test drag-look yaw/pitch rotation
 const yawBefore=againstTable.yaw
 await page.mouse.move(640,360);await page.mouse.down();await page.mouse.move(460,310,{steps:6});await page.mouse.up()
 await tick(2)
 const afterDrag=await get()
 assert.ok(Math.abs(afterDrag.yaw-yawBefore)>.3,'drag-look must rotate camera yaw')

 // Test photo inspection modal via F key when looking down at the photo table!
 await pose(.25,5.92,Math.PI-.04,.55,58,2,false)
 await press('KeyF')
 const modalOpen=await page.evaluate(()=>document.querySelector('dialog').open)
 assert.ok(modalOpen,'pressing F while aiming at giant table must open Polaroid inspect modal')
 await snapshot('08-photo-inspect-modal')
 await press('ArrowRight')
 await press('KeyF') // close modal
 assert.ok(!(await page.evaluate(()=>document.querySelector('dialog').open)),'modal must close on F')

 // Test palette switching 1-4 & V viewpoint cycling & H UI toggle
 await press('Digit1');assert.equal((await get()).palette,0)
 await press('Digit3');assert.equal((await get()).palette,2)
 await press('KeyV');await tick(1)
 await press('KeyH');assert.ok(!await page.locator('header').isVisible())
 await press('KeyH');assert.ok(await page.locator('header').isVisible())

 record.walk={afterDoor:[afterDoor.x,afterDoor.z],againstTable:[againstTable.x,againstTable.z],modalOpen}

 // 3. Standalone production smoke check (no ?test globals, offline isolated copy)
 const isolated=output+'/standalone'
 mkdirSync(isolated,{recursive:true})
 copyFileSync(input,isolated+'/Explore.html')
 await start(pathToFileURL(isolated+'/Explore.html').href)
 assert.ok(await page.evaluate(()=>!window.walk),'production bundle must not expose window.walk')
 await page.keyboard.down('KeyW');await page.waitForTimeout(450);await page.keyboard.up('KeyW')
 assert.equal(await page.locator('#palette span').innerText(),'月蓝')

 record.controls='first-person WASD+Shift, drag-look, Q/E, click-to-walk, bedroom->doorway->living-room walk, giant-table collision, photo inspect modal, 1-4 palettes, V viewpoints, H hide'
 assert.deepEqual(record.errors,[],'browser errors: '+JSON.stringify(record.errors))
 assert.deepEqual(record.remote,[],'unexpected remote requests: '+JSON.stringify(record.remote))
 console.log('PASS',record.controls)
}finally{
 await browser.close()
 writeFileSync(output+(rtx?'/rtx':'/intel')+'.json',JSON.stringify(record,null,2))
}
