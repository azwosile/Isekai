import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const read = name => readFileSync(new URL(name,import.meta.url),'utf8')

function meter() {
  const handlers = {}, labels = []
  const window = {addEventListener: (type, fn) => { handlers[type] = fn }}
  const document = {
    getElementById: () => null, createElement: () => ({style:{}}),
    body:{appendChild: label => labels.push(label)}, addEventListener: window.addEventListener
  }
  runInNewContext(read('frame-meter.js'), {window, document, parent:window})
  const press = () => handlers.keydown({code:'KeyP',stopImmediatePropagation(){}, preventDefault(){}})
  const canvas = {id:'arena',width:1440,height:810}
  return {labels,press,feed:t=>window.arenaMeter.sample(t,canvas),reset:handlers.visibilitychange}
}

test('P enables the counter, slowest 1% uses mean frame time, pause clears history', () => {
  const {labels,press,feed,reset} = meter()
  feed(50)
  assert.equal(labels.length,0)
  press()
  feed(0)
  for (let i=1;i<=29;i++) feed(i*20)
  feed(620)
  assert.match(labels[0].textContent,/48.4 FPS.*1% Low 25.0.*2D.*1440×810/)
  reset()
  assert.ok(labels[0].hidden)
  for (let i=0;i<=30;i++) feed(9000+i*20)
  assert.match(labels[0].textContent,/50.0 FPS.*1% Low 50.0/)
  press()
  assert.ok(labels[0].hidden)
})

test('Meter drops old spikes from the rolling five seconds',()=>{
  const {labels,press,feed} = meter()
  press()
  feed(0)
  feed(300)
  for(let i=1; i<=310; i++) feed(300+i*20)
  assert.match(labels[0].textContent,/50.0 FPS.*1% Low 50.0/)
})

test('Retina arena adapts only to sustained pressure and recovers after stable frames',()=>{
  const js=read('src/game.js')
  const fn=js.slice(js.indexOf('  arenaRatio(dt,'),js.indexOf('  render(sim, dt) {'))
  const state=runInNewContext('({resolution:1,pressure:0,calm:0,settle:0,'+fn+'})',{
    document:{hidden:false}, window:{devicePixelRatio:2},
    clamp:(x,l,h)=>Math.min(h,Math.max(l,x))
  })
  const frame=(dt,active=true)=>state.arenaRatio(dt,1440*810,active)
  assert.equal(frame(.05),2)
  for(let i=0;i<5;i++)assert.equal(frame(.016),2)
  for(let i=0;i<110;i++)frame(.034)
  assert.equal(frame(.034),1.6)
  assert.equal(frame(.034,false),2)
  for(let i=0;i<710;i++)frame(.016)
  assert.equal(frame(.016),2)
  assert.equal(state.arenaRatio(.033,3840*2160,true),1)
})
