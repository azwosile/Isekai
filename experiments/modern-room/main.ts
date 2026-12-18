import {createScene} from './scene.ts'
const canvas=document.querySelector('canvas')!
const nav=document.querySelector('nav')!,help=document.querySelector('aside')!
const button=(id:string)=>document.getElementById(id)!
const palettes=document.querySelectorAll<HTMLButtonElement>('[data-p]')
const world=createScene(canvas)
const c=world.controls
const q=new URLSearchParams(location.search)
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x))
const slider=document.querySelector('input')!
function display(){
  button('light').setAttribute('aria-pressed',String(c.lit))
  button('light').textContent=c.lit?'光影开':'光影关'
  slider.value=String(c.sun)
  button('degrees').textContent=c.sun+'°'
  button('elevation').style.opacity=c.lit?'1':'.54'
  palettes.forEach((el,i)=>el.setAttribute('aria-pressed',String(i===c.scheme)))
  button('actor').textContent=c.show?'隐藏人形':'显示人形'
  button('view').textContent=['随行','全景','近景'][c.mode]!
}
function chromeToggle(){
  nav.hidden=!nav.hidden;help.hidden=true;button('back').hidden=!nav.hidden
}
function resize(){
  world.resize({width:innerWidth,height:innerHeight,dpr:devicePixelRatio})
}
function scheme(i:number){world.palette(i);display()}
palettes.forEach((el,i)=>el.onclick=()=>scheme(i))
button('light').onclick=()=>{c.lit=!c.lit;display()}
slider.oninput=()=>{c.lit=true;c.sun=Number(slider.value);display()}
button('actor').onclick=()=>{c.show=!c.show;display()}
button('view').onclick=()=>{world.preset((c.mode+1)%3);display()}
button('hide').onclick=button('back').onclick=chromeToggle
button('help').onclick=()=>help.hidden=!help.hidden
canvas.ondblclick=chromeToggle
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);help.hidden=true}
canvas.onpointermove=e=>{
  if(!canvas.hasPointerCapture(e.pointerId))return
  c.yaw-=e.movementX*.0049
  c.pitch=clamp(c.pitch+e.movementY*.004,-.054,1.13)
}
canvas.onwheel=e=>{c.distance=clamp(c.distance*Math.exp(e.deltaY*.00081),3.92,32)}
window.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey)return
  if(e.target===slider&&e.code.startsWith('Arrow'))return
  c.keys.add(e.code)
  if(e.repeat)return
  if(/^Digit[1-4]$/.test(e.code))scheme(Number(e.code[5])-1)
  if(e.code==='KeyR'){world.reset();display()}
  if(e.code==='KeyV')button('view').click()
  if(e.code==='KeyL')button('light').click()
  if(e.code==='KeyM')button('actor').click()
  if(e.code==='KeyH')chromeToggle()
  if(e.code==='Escape'){help.hidden=true;if(nav.hidden)chromeToggle()}
})
window.addEventListener('keyup',e=>c.keys.delete(e.code))
window.addEventListener('blur',world.exit)
window.addEventListener('resize',resize)
world.preset(clamp(Number(q.get('view'))||0,0,2)|0)
world.palette(clamp(Number(q.get('p'))||0,0,3)|0)
c.show=!q.has('empty')
c.lit=!q.has('flat')
c.sun=clamp(Number(q.get('sun'))||13,8,60)
if(q.has('clean'))chromeToggle()
for(const k of ['yaw','pitch','distance','lift','offset'] as const)if(q.has(k))c[k]=Number(q.get(k))
display();resize()
let last=0
function draw(dt:number){
  world.update({dt})
  const render=world.renderer.info.render
  canvas.dataset.state=[c.mode,c.scheme,+c.show,c.yaw,c.distance,world.pos.x,world.pos.z,+c.lit,c.sun].join(',')
  canvas.dataset.calls=String(render.calls)
  canvas.dataset.triangles=String(render.triangles)
}
function frame(now:number){
  draw(last&&!q.has('still')?(now-last)/1000:0)
  last=now
  requestAnimationFrame(frame)
}
if(q.has('capture')){
  Object.assign(window,{world,draw})
  draw(0)
}else requestAnimationFrame(frame)
