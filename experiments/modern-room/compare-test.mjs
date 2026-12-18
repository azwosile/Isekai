import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome'})
try{
 const page=await browser.newPage({viewport:{width:1280,height:850}})
 await page.context().setOffline(true)
 await page.goto(pathToFileURL('../Compare.html').href)
 const buttons=page.locator('nav button')
 assert.equal(await buttons.count(),7)
 for(const b of await buttons.all()){
   await b.click()
   await page.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())))
   assert.ok(await page.evaluate(()=>[...document.images].every(img=>img.naturalWidth===1920&&img.naturalHeight===1080)))
 }
 await buttons.first().click()
 await page.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())))
 await page.locator('section').screenshot({path:'../renders/split.png'})
 await page.screenshot({path:'dist/compare.png'})
 await page.mouse.move(640,420)
 await page.mouse.down();await page.mouse.move(390,420);await page.mouse.up()
 const x=Number(await page.locator('input').inputValue())
 assert.ok(x<380&&x>200)
 await page.mouse.dblclick(627,420)
 assert.equal(await page.locator('input').inputValue(),'500')
 console.log('7 pairs / split / reset OK')
} finally{await browser.close()}
