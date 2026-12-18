import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {mkdirSync} from 'node:fs'
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--force-high-performance-gpu','--force_high_performance_gpu','--use-angle=d3d11','--enable-features=WebGLHighPerformancePowerPreference']})
try{
 const page=await browser.newPage({viewport:{width:1280,height:720}})
 await page.context().setOffline(true)
 page.on('pageerror',e=>console.error(e.message.slice(0,400)))
 page.on('console',m=>console.log(m.text().slice(0,600)))
 const folder='dist/explore/'
 mkdirSync(folder,{recursive:true})
 await page.goto(pathToFileURL('../Explore.html').href+'?test')
 await page.waitForSelector('canvas[data-ready]',{timeout:10000})
 const shot=async(name,x,z,yaw,pitch,distance,theme=0,angle=-.035,first=false)=>{
  const r=await page.evaluate(([x,z,yaw,pitch,distance,theme,angle,first])=>{
    const w=window.walk;w.reset();if(first)w.view()
    Object.assign(w.p,{x,z});Object.assign(w.c,{yaw,pitch,distance})
    w.setP(theme)
    for(let i=0;i<6;i++)w.draw(.04)
    w.draw(0)
    return [w.stats(),w.cam.position.toArray()]
  },[x,z,yaw,pitch,distance,theme,angle,first])
  console.log(name,r)
  await page.screenshot({path:folder+name+'.png'})
 }
 await page.screenshot({path:folder+'start.png'})
 await page.keyboard.press('h')
 await shot('night',.025,.784,-.166,.286,2.86,2)
 await shot('back',-.202,.434,Math.PI,.25,2.65)
 await shot('backwall',.452,.241,Math.PI,.016,2.65,0,0,true)
 await shot('door',4.214,-.176,Math.PI,.23,2.6)
 await shot('near',.024,.49,-.16,.16,1.46)
 await shot('high',-.25,.75,-.635,.74,2.81)
 await shot('bed',-1.21,1.98,-.4,.25,3,1)
 await shot('entry',2.85,.16,-Math.PI/2,.151,2.35)
}finally{await browser.close()}
