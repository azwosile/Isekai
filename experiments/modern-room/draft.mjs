import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu']})
try{
 const page=await browser.newPage({viewport:{width:1024,height:576}})
 page.on('pageerror',console.error);page.on('console',m=>console.log(m.text().slice(0,1300)))
 await page.context().setOffline(true)
 await page.goto(pathToFileURL('../Apartment.html').href+'?clean&still')
 await page.waitForSelector('[data-state]',{timeout:5000})
 if(process.env.POSE){
 const poses=JSON.parse(process.env.POSE)
 for(const [index,[yaw,pitch,reach,pan,fov,view,p]] of poses.entries()){
 await page.evaluate(([yaw,pitch,reach,pan,view,p])=>{let w=window.wt;w.pose(view||0);w.setP(p||0);Object.assign(w.c,{yaw,pitch,reach,pan});w.draw(0)},[yaw,pitch,reach,pan,view,p])
 await page.screenshot({path:'dist/cam'+index+'.png'})
 }
 }
 for(const arg of process.argv.slice(2)){
  let [v,p,a]=arg.split('-').map(Number)
  await page.evaluate(([v,p,a])=>{const w=window.wt;w.pose(v);w.setP(p);w.setSun(a||13);w.draw(0)},[v,p,a])
  await page.screenshot({path:'dist/'+arg+'.png'})
 }
}finally{await browser.close()}
