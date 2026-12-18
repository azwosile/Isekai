import * as T from 'three'
import {contacts} from './occlusion.ts'
import {lighting} from './roomLight.ts'
import {room} from './apartment.ts'
import {mannequin} from './forms.ts'
const params=new URLSearchParams(location.search)
const $=(s:string)=>document.querySelector<HTMLElement>(s)!
const canvas=document.querySelector('canvas')!
const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
const scene=new T.Scene(), cam=new T.PerspectiveCamera(43,1,.053,220)
const light=lighting(renderer,scene),ao=contacts(renderer,cam)
const poses:[string,number[],number[],number][]=[
 ['全景',[-1.832,1.945,3.737],[.041,1.128,-1.54],44.2],
 ['床边',[-2.425,1.649,2.486],[.59,1.168,-1.418],44],
 ['工作台',[1.057,1.609,.62],[1.644,1.255,-1.57],39],
 ['窗边',[.717,1.589,.863],[-.788,1.465,-1.824],42],
 ['剖面',[0,3.25,8.2],[.45,1.2,-1.05],2*Math.atan(36*9/32/28)*180/Math.PI],
 ['原模型',[0,3.25,8.2],[.45,1.2,-1.05],2*Math.atan(36*9/32/28)*180/Math.PI]
]
const clamp=T.MathUtils.clamp
async function openRoom(){
 const model=await room(light.paint)
 const dummy=mannequin(light.paint)
 const pos=dummy.root.position
 pos.set(.021,.039,.593)
 scene.add(model.original,model.inside,model.exterior,model.foliage,model.sideTree,model.decor,model.shell,dummy.root)
 const c={p:0,sun:13,view:0,lit:!params.has('flat'),show:params.has('scale'),yaw:0,pitch:0,reach:0,pan:0}
 let azimuth=0
 const keys=new Set<string>(),focus=new T.Vector3()
 const slider=$('#sun') as HTMLInputElement
 function pose(idx:number){
    c.view=idx;const [name,eye,target]=poses[idx]!
    focus.fromArray(target)
    const offset=new T.Vector3().fromArray(eye).sub(focus)
    c.reach=offset.length();c.yaw=azimuth=Math.atan2(offset.x,offset.z);c.pitch=Math.asin(offset.y/c.reach);c.pan=0
    $('#view').textContent=name+' ▸';model.shell.visible=idx<4
    model.original.visible=idx===5
    for(const obj of [model.inside,model.exterior,model.decor,model.foliage,model.sideTree])obj.visible=idx!==5
    scene.background=idx===5?new T.Color(.027,.034,.061):null
    light.set(c.p); resize()
 }
 function resize(){
    const w=innerWidth,h=innerHeight
    renderer.setPixelRatio(Math.min(devicePixelRatio,Math.max(1,Math.sqrt(2700000/(w*h)))))
    renderer.setSize(w,h,false)
    ao.resize();cam.aspect=w/h;cam.fov=2*Math.atan(Math.tan(poses[c.view]![3]*Math.PI/360)*Math.max(1,1.4/cam.aspect))*180/Math.PI
    cam.updateProjectionMatrix()
 }
 function setP(n:number){
    c.p=n;light.set(n);model.palette(n)
    document.querySelectorAll<HTMLElement>('[data-p]').forEach(btn=>btn.setAttribute('aria-pressed',String(Number(btn.dataset.p)===n)))
 }
 function setSun(n:number){
    c.sun=clamp(n,8,60);slider.value=String(c.sun);$('output').textContent=c.sun+'°'
 }
 function setLit(v:boolean){c.lit=v;$('#lit').textContent=v?'增强光':'基础光';slider.disabled=!v}
 const clean=()=>document.body.classList.toggle('clean')
 if(params.has('clean'))clean()
 setP(clamp(Math.trunc(Number(params.get('p'))||0),0,3))
 setLit(c.lit);setSun(Number(params.get('sun'))||13);pose(clamp(Math.trunc(Number(params.get('view'))||0),0,poses.length-1))
 const nextView=()=>pose((c.view+1)%poses.length)
 $('#view').onclick=nextView;$('#lit').onclick=()=>setLit(!c.lit);$('#hide').onclick=clean
 $('#toggle').onclick=()=>$('#help').hidden=!$('#help').hidden
 slider.oninput=()=>setSun(Number(slider.value))
 for(const btn of document.querySelectorAll<HTMLElement>('[data-p]'))btn.onclick=()=>setP(Number(btn.dataset.p))
 window.addEventListener('resize',resize)
 window.onkeydown=e=>{
    if(e.target===slider&&e.key.startsWith('Arrow'))return
    keys.add(e.code)
    if(e.repeat)return
    if(/^[1-4]$/.test(e.key))setP(Number(e.key)-1)
    if(e.code==='KeyH')clean()
    if(e.code==='KeyM')c.show=!c.show
    if(e.code==='KeyL')setLit(!c.lit)
    if(e.code==='KeyV')nextView()
    if(e.code==='KeyR')pose(0)
 }
 window.onkeyup=e=>keys.delete(e.code);window.onblur=()=>keys.clear()
 canvas.ondblclick=clean
 canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId)
 canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId)){
    c.yaw=clamp(c.yaw-e.movementX*.003,azimuth-.8,azimuth+.8);c.pitch=clamp(c.pitch+e.movementY*.0025,-.23,.56)
 }}
 canvas.onwheel=e=>c.reach=clamp(c.reach*Math.exp(e.deltaY*.00071),.82,10.4)
 let clock=.5
 function draw(dt:number){
    clock+=dt
    const k=(a:string,b:string)=>Number(keys.has(a)||keys.has(b))
    c.pan=clamp(c.pan+dt*(k('ArrowRight','KeyD')-k('ArrowLeft','KeyA')),-1.3,1.3)
    c.reach=clamp(c.reach+dt*(k('ArrowDown','KeyS')-k('ArrowUp','KeyW')),.82,10.4)
    const p=focus.clone();p.x+=c.pan
    const a=c.yaw,d=c.reach*Math.cos(c.pitch)
    cam.position.set(p.x+d*Math.sin(a),p.y+c.reach*Math.sin(c.pitch),p.z+d*Math.cos(a))
    if(c.view<4){
      cam.position.x=clamp(cam.position.x,-3.28,3.27)
      cam.position.y=clamp(cam.position.y,.6,2.74)
      cam.position.z=clamp(cam.position.z,c.view===2?-.35:-.43,3.92)
    }
    cam.lookAt(p);dummy.root.visible=c.show
    light.draw(cam,clock,pos,c.show,c.lit,c.sun,model.exterior,model.decor,false,c.lit?ao.rt:null)
    if(c.lit)ao.resolve()
    canvas.dataset.state=[c.p,c.sun,c.view,+c.lit,+c.show].join(',')
 }
 Object.assign(window,{wt:{draw,c,keys,pose,setLit,setSun,setP,renderer,samples:ao.samples,imported:model.imported}})
 draw(0)
 if(!params.has('still')&&!params.has('capture')){
   let last=performance.now()
   const loop=(t:number)=>{draw(Math.min(.061,(t-last)/1000));last=t;requestAnimationFrame(loop)}
   requestAnimationFrame(loop)
 }
}
openRoom().catch(e=>{console.error(e);document.body.textContent='加载失败 · '+e})
