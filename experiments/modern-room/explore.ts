import * as T from 'three'
import {contacts} from './occlusion.ts'
import {lighting} from './roomLight.ts'
import {room} from './apartment.ts'
import {livingRoom} from './living-room.ts'
import {returnWall} from './walk-decor.ts'
import {ground,route,slide} from './walk-space.ts'

const get=(s:string)=>document.querySelector<HTMLElement>(s)!
const canvas=document.querySelector('canvas')!
const $click=(s:string,fn:()=>void)=>{get(s).onclick=()=>{fn();canvas.focus({preventScroll:true})}}
const {PI,sin,cos,hypot}=Math,{clamp}=T.MathUtils

async function explore(){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
 const gl=renderer.getContext(),dbg=gl.getExtension('WEBGL_debug_renderer_info')
 const low=dbg&&/intel|swiftshader|mali|adreno/i.test(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL))
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(54,1,.037,220)
 const light=lighting(renderer,scene),ao=contacts(renderer,cam)
 const apt=await room(light.paint)
 const lounge=await livingRoom(light.paint)
 apt.original.geometry.dispose()
 // Keep living-room glazing, photo drop shadows and distant skyline out of the shadow depth pass.
 apt.decor.add(lounge.decor)
 apt.exterior.add(lounge.exterior)
 scene.add(apt.shell,apt.inside,apt.decor,apt.exterior,apt.sideTree,apt.foliage,returnWall(light.paint),lounge.root)

 const p=new T.Vector3()
 const keys=new Set<string>(),stick=new T.Vector2()
 // Default to the recommended 月蓝 (index 2) night-rain palette; 1-4 switches all four palettes.
 const c={yaw:0,pitch:0,fov:60,sun:13,palette:2,quality:low?0:1,running:false}
 let clock=0,moving=false,hold=0,station=0
 const viewpoints=[
   {x:1.85,z:4.92,yaw:PI-.57,pitch:.14,fov:60},  // Living room entrance looking across giant photo table & giant printer
   {x:.25,z:5.92,yaw:PI-.04,pitch:.52,fov:58},   // Close-up overlooking giant photo table & Stage 1 props
   {x:-.35,z:1.85,yaw:PI+.88,pitch:.08,fov:60},  // Bedroom looking through the open doorway into living room
   {x:-.55,z:2.35,yaw:-.19,pitch:.11,fov:58},    // Bedroom & study desk (02:17 clock & rain windows)
   {x:2.735,z:-.098,yaw:-PI/2,pitch:.11,fov:66}  // Entry vestibule
 ]
 let path:T.Vector3[]=[]
 const dest=new T.Mesh(new T.RingGeometry(.107,.132,40),new T.ShaderMaterial({
   vertexShader:'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:'void main(){gl_FragColor=vec4(.57,1.,.85,.88);}',transparent:true,depthWrite:false,side:T.DoubleSide
 }))
 dest.rotation.x=-PI/2;dest.visible=false;apt.decor.add(dest)
 let toastTimer=0
 function toast(msg:string){
   window.clearTimeout(toastTimer)
   get('#toast').textContent=msg;get('#toast').style.opacity='1'
   toastTimer=window.setTimeout(()=>{get('#toast').style.opacity='0'},1450)
 }
 const hint=get('.dock'),guide=get('#guide'),area=get('#area'),arrow=get('#arrow')
 let engaged=false
 const act=()=>{if(!engaged){engaged=true;hint.style.opacity='0'}}
 function stop(){path=[];dest.visible=false;hold=0}
 function settings(open:boolean){guide.hidden=!open;get('#help').setAttribute('aria-expanded',String(open))}
 function setLens(angle:number){
   const fov=2*Math.atan(Math.tan(angle*PI/360)*Math.min(1.42,Math.max(1,1.23/cam.aspect)))*180/PI
   if(Math.abs(cam.fov-fov)>.015){cam.fov=fov;cam.updateProjectionMatrix()}
 }
 const resize=()=>{
   const w=Math.max(1,innerWidth),h=Math.max(1,innerHeight)
   const budget=[945000,1792000,3840000][c.quality]!
   renderer.setPixelRatio(Math.min(devicePixelRatio,Math.sqrt(budget/(w*h))))
   renderer.setSize(w,h,false)
   ao.resize()
   cam.aspect=w/h
   cam.updateProjectionMatrix()
   get('#quality').textContent=['轻量画质','标准画质','精细画质'][c.quality]!
 }
 const sun=get('#sun') as HTMLInputElement
 sun.oninput=()=>{c.sun=sun.valueAsNumber;get('output').textContent=c.sun+'°'}
 function setP(n:number){
   c.palette=n;light.set(n);apt.palette(n);lounge.palette(n)
   get('#palette span').textContent=['青瓷','琥珀','月蓝','蔷薇'][n]!
   get('#bulb').style.background=['#7adcca','#ffbd5a','#a0abff','#ffa8b8'][n]!
 }
 function quality(){c.quality=(c.quality+1)%3;resize();toast(get('#quality').textContent!)}

 const modal=document.querySelector('dialog')!
 const paper=get('#print')
 paper.style.backgroundImage='url("'+lounge.atlas+'")'
 let opened=0
 function displayPhoto(tile:number){
   stop()
   keys.clear()
   stick.set(0,0)
   opened=(tile+64)%64
   paper.style.backgroundPosition=(opened%8*100/7)+'% '+(Math.floor(opened/8)*100/7)+'%'
   get('#sequence').textContent=String(opened+1).padStart(2,'0')+' / 64'
   if(!modal.open)modal.showModal()
 }
 get('#putback').onclick=()=>modal.close()
 get('#previous').onclick=()=>displayPhoto(opened-1)
 get('#next').onclick=()=>displayPhoto(opened+1)
 modal.onclick=e=>{if(e.target===modal)modal.close()}
 modal.onclose=()=>canvas.focus({preventScroll:true})

 function go(index:number){
   station=index
   const pose=viewpoints[index]!
   stop();keys.clear();stick.set(0,0)
   c.yaw=pose.yaw;c.pitch=pose.pitch;c.fov=pose.fov
   c.running=false;get('#run').setAttribute('aria-pressed','false')
   p.set(pose.x,ground(pose.x,pose.z),pose.z)
   settings(false)
 }
 function view(){go((station+1)%viewpoints.length)}
 function reset(){
   go(0)
   engaged=false;hint.style.opacity='1'
 }
 const clean=()=>{settings(false);document.body.classList.toggle('hidden')}
 $click('#help',()=>settings(!!guide.hidden));$click('#close',()=>settings(false))
 $click('#view',view);$click('#palette',()=>setP((c.palette+1)%4))
 $click('#reset',reset);$click('#quality',quality)
 $click('#run',()=>{c.running=!c.running;get('#run').setAttribute('aria-pressed',String(c.running))})
 window.addEventListener('resize',resize)
 const key=(a:string,b:string)=>Number(keys.has(a)||keys.has(b))
 const motion=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyQ','KeyE']
 window.onkeydown=e=>{
   if(e.metaKey||e.altKey||e.ctrlKey||e.isComposing)return
   if(modal.open){
     if(e.code==='ArrowLeft')displayPhoto(opened-1)
     if(e.code==='ArrowRight')displayPhoto(opened+1)
     if(e.code==='KeyF')modal.close()
     return
   }
   if(e.target===sun&&e.key.startsWith('Arrow'))return
   if(motion.includes(e.code)){act();e.preventDefault()}
   keys.add(e.code)
   if(e.repeat)return
   if(/^Digit[1-4]$/.test(e.code))setP(Number(e.code.slice(-1))-1)
   switch(e.code){
    case 'KeyV':view();break
    case 'KeyF':target(innerWidth/2,innerHeight/2,true);break
    case 'KeyH':clean();break
    case 'KeyR':reset();break
    case 'KeyL':quality();break
    case 'Escape':settings(false);stop();document.body.classList.remove('hidden');break
   }
 }
 window.onkeyup=e=>keys.delete(e.code)
 window.onblur=()=>{keys.clear();stick.set(0,0);stop()}
 const ray=new T.Raycaster(),floor=new T.Plane(new T.Vector3(0,1,0),0),point=new T.Vector3()
 function target(x:number,y:number,photoOnly=false){
   ray.setFromCamera(new T.Vector2(2*x/innerWidth-1,1-2*y/innerHeight),cam)
   if(p.z>4.025){
      const hit=ray.intersectObject(lounge.prints,false)[0]
      if(hit?.face){
        const tile=lounge.prints.geometry.getAttribute('tile').getX(hit.face.a)
        displayPhoto(tile)
        return
      }
   }
   if(photoOnly){toast('对准桌上的相片按 F 查看');return}
   if(!ray.ray.intersectPlane(floor,point)||point.distanceTo(cam.position)>12)return
   const list=route(p,point.x,point.z)
   if(!list.length){stop();toast('请点空地移动');return}
   path=list;hold=0
   dest.position.copy(path.at(-1)!);dest.position.y=ground(dest.position.x,dest.position.z)+.014
   dest.visible=true;act()
 }
 let id=-1,x=0,y=0,x0=0,y0=0,drag=false,lastTap=-1000,tapTimer=0
 canvas.oncontextmenu=e=>e.preventDefault()
 canvas.onpointerdown=e=>{
   if(id!==-1)return
   if(!guide.hidden){settings(false);return}
   canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId)
   id=e.pointerId;x=x0=e.clientX;y=y0=e.clientY;drag=false
 }
 canvas.onpointermove=e=>{
   if(e.pointerId!==id)return
   if(!drag&&hypot(e.clientX-x0,e.clientY-y0)>3){drag=true;act()}
   if(drag){
     const r=e.pointerType==='touch'?.007:.0053
     c.yaw-=(e.clientX-x)*r
     c.pitch=clamp(c.pitch+(e.clientY-y)*r*.76,-1.4,1.515)
     x=e.clientX;y=e.clientY
   }
 }
 canvas.onpointerup=e=>{
   if(id!==e.pointerId)return
   id=-1
   if(drag||e.button!==0)return
   if(e.timeStamp-lastTap<305){clearTimeout(tapTimer);stop();clean();lastTap=-1000;return}
   lastTap=e.timeStamp
   const a=e.clientX,b=e.clientY
   clearTimeout(tapTimer)
   tapTimer=window.setTimeout(()=>{if(!moving||path.length)target(a,b)},165)
 }
 canvas.onlostpointercapture=e=>{if(id===e.pointerId)id=-1}
 canvas.onwheel=e=>{
   e.preventDefault()
   c.fov=clamp(c.fov+clamp(e.deltaY,-200,200)*.042,29,80)
 }
 const pad=get('#stick'),nub=get('#stick i')
 let padId=-1
 function setStick(e:PointerEvent){
   if(e.pointerId!==padId)return
   const rect=pad.getBoundingClientRect()
   stick.set(e.clientX-rect.left-rect.width/2,e.clientY-rect.top-rect.height/2).divideScalar(36).clampLength(0,1)
   nub.style.transform='translate('+stick.x*31+'px,'+stick.y*31+'px)'
 }
 pad.onpointerdown=e=>{act();padId=e.pointerId;pad.setPointerCapture(padId);setStick(e)}
 pad.onpointermove=setStick
 pad.onlostpointercapture=e=>{if(e.pointerId===padId){stick.set(0,0);nub.style.transform='';padId=-1}}

 const focus=new T.Vector3()
 function step(dt:number){
   c.yaw+=dt*1.98*(Number(keys.has('KeyQ'))-Number(keys.has('KeyE')))
   const running=c.running||keys.has('ShiftLeft')||keys.has('ShiftRight')
   const speed=running?2.81:1.444
   let strafe=key('KeyD','ArrowRight')-key('KeyA','ArrowLeft')+stick.x
   let fwd=key('KeyW','ArrowUp')-key('KeyS','ArrowDown')-stick.y
   const len=hypot(strafe,fwd)
   let vx=0,vz=0
   if(len>.085){
     stop()
     strafe/=Math.max(1,len);fwd/=Math.max(1,len)
     vx=strafe*cos(c.yaw)-fwd*sin(c.yaw);vz=-strafe*sin(c.yaw)-fwd*cos(c.yaw)
   }else if(path.length){
     const aim=path[0]!,dx=aim.x-p.x,dz=aim.z-p.z
     const d=hypot(dx,dz)
     if(d>.00001){
       const rate=1/Math.max(speed*dt,d)
       vx=dx*rate;vz=dz*rate
     }
   }
   const x=p.x,z=p.z
   if(vx||vz)slide(p,vx*dt*speed,vz*dt*speed)
   const dist=hypot(p.x-x,p.z-z)
   if(path.length){
     const q=path[0]!
     if(hypot(p.x-q.x,p.z-q.z)<.008){path.shift();hold=0}
     else if(dist<dt*.08)hold+=dt
     else hold=0
     if(!path.length||hold>.4)stop()
   }
   moving=dist>.00001
   p.y=ground(p.x,p.z)
   dest.scale.setScalar(.98+sin(clock*6)*.12)
   const label=p.z>4.03
     ?(p.z>5.55&&p.z<9.25&&Math.abs(p.x-.18)<2.82?'相片桌':(p.x<-1.4&&p.z<5.55?'打印角':'客厅'))
     :p.x>3.42?'玄关'
     :p.z>2.36&&Math.abs(p.x)<1.38&&cos(c.yaw)<0?'唱片角'
     :p.x>1.02&&p.z<1.14?'工作台'
     :p.x<-.82?'床边':'卧室'
   if(area.textContent!==label)area.textContent=label
   arrow.style.transform='rotate('+(-c.yaw)+'rad)'
 }
 function draw(dt:number){
   if(modal.open)return
   clock+=dt
   const steps=Math.max(1,Math.ceil(dt/.0167))
   for(let j=0;j<steps;j++)step(dt/steps)
   const detailed=c.quality!==0
   // Clean first-person eye height (1.646m above floor/rug), zero third-person avatar.
   cam.position.set(p.x,1.646+p.y,p.z)
   const horizontal=cos(c.pitch)
   focus.set(-sin(c.yaw)*horizontal,-sin(c.pitch),-cos(c.yaw)*horizontal)
   cam.lookAt(focus.add(cam.position))
   setLens(c.fov)
   light.draw(cam,clock,p,false,true,c.sun,apt.exterior,apt.decor,false,detailed?ao.rt:null)
   if(detailed)ao.resolve()
 }
 setP(2);reset();resize()
 draw(0)
 get('#load').remove()
 canvas.dataset.ready='yes'
 if(new URLSearchParams(location.search).has('test')){
   Object.assign(window,{walk:{p,c,cam,draw,keys,reset,view,go,setP,route,stop,prints:lounge.prints,anchors:lounge.anchors,scene,stats:()=>({length:path.length,calls:renderer.info.render.calls})}})
 }else{
   let last=performance.now()
   function tick(t:number){
     const dt=clamp((t-last)*.001,0,.089);last=t
     draw(dt);requestAnimationFrame(tick)
   }
   requestAnimationFrame(tick)
 }
}
explore().catch(err=>{
 console.error(err);get('#load').textContent='暂时无法打开公寓。请用支持 WebGL 2 的浏览器开启硬件加速后重试。'
})
