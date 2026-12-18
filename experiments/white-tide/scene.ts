import * as T from 'three'
import {coast, gateZ, mannequin} from './coast.ts'
import {lighting} from './light.ts'

export interface Size {width:number;height:number;dpr:number}
export interface Controls {
  keys:Set<string>
  yaw:number
  pitch:number
  distance:number
  lift:number
  offset:number
  mode:number
  scheme:number
  show:boolean
  lit:boolean
  sun:number
}

export function createScene(canvas:HTMLCanvasElement){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(43,1,.12,220)
  const light=lighting(renderer,scene)
  const {city,islands,gem}=coast(light.paint)
  const dummy=mannequin(light.paint)
  const pos=dummy.root.position
  scene.add(city,islands,gem,dummy.root)

  const controls:Controls={
    keys:new Set(),yaw:0,pitch:0,distance:1,lift:0,offset:0,mode:0,scheme:0,show:true,lit:true,sun:13
  }
  const clamp=T.MathUtils.clamp
  const target=new T.Vector3()
  const eye=new T.Vector3()
  const dir=new T.Vector3()
  const hit=new T.Vector3()
  const blocks=[-1,1].map(s=>new T.Box3(
    new T.Vector3(3.13*s-.72,-.2,gateZ-1.01),new T.Vector3(3.13*s+.72,4.16,gateZ+1.01)))
  const ray=new T.Ray()
  let clock=.5,walk=0,amount=0,heading=Math.PI
  function preset(v:number){
    const c=controls
    c.mode=v
    if(!v)Object.assign(c,{yaw:.166,pitch:.06,distance:10.95,lift:2.004,offset:.838})
    if(v===1)Object.assign(c,{yaw:.81,pitch:.34,distance:27.7,lift:1.65,offset:3.45})
    if(v===2)Object.assign(c,{yaw:.059,pitch:.073,distance:6.16,lift:1.43,offset:.72})
  }
  function reset(){
    controls.keys.clear();preset(0)
    pos.set(-.06,0,3.28)
    heading=dummy.root.rotation.y=Math.PI
    walk=amount=0
  }
  reset()
  function resize({width,height,dpr}:Size){
    if(!width||!height)return
    renderer.setPixelRatio(Math.min(Math.max(1,dpr),Math.max(1,Math.sqrt(2700000/(width*height)))))
    renderer.setSize(width,height,false)
    cam.aspect=width/height
    cam.updateProjectionMatrix()
  }
  function palette(n:number){controls.scheme=n;light.set(n)}
  function update({dt}:{dt:number}){
    const c=controls,keys=c.keys
    const step=clamp(dt,0,.08)
    clock+=step
    const key=(a:string,b:string)=>Number(keys.has(a)||keys.has(b))
    const x=key('KeyD','ArrowRight')-key('KeyA','ArrowLeft')
    const z=key('KeyS','ArrowDown')-key('KeyW','ArrowUp')
    const sn=Math.sin(c.yaw),cs=Math.cos(c.yaw)
    const prevX=pos.x,prevZ=pos.z
    if(x||z){
      const u=cs*x+sn*z,v=-sn*x+cs*z
      heading=Math.atan2(u,v)
      const k=3.44*step/Math.hypot(x,z)
      pos.x=clamp(pos.x+k*u,-2.53,2.53)
      pos.z=clamp(pos.z+k*v,-12.1,12.49)
      const r=Math.hypot(pos.x,pos.z-gateZ)
      if(r<1.61){
        pos.x=1.61*pos.x/(r||1)
        pos.z=gateZ+1.61*(pos.z-gateZ)/(r||1)
        pos.x=clamp(pos.x,-2.53,2.53)
      }
    }
    const radius=Math.hypot(pos.x,pos.z-gateZ)
    pos.y=radius<4.11?.182:radius<4.29?.104:0
    const dist=Math.hypot(pos.x-prevX,pos.z-prevZ)
    walk+=dist*3.09
    amount=T.MathUtils.damp(amount,dist>.001?1:0,12,step)
    const dYaw=heading-dummy.root.rotation.y
    dummy.root.rotation.y+=Math.atan2(Math.sin(dYaw),Math.cos(dYaw))*(1-Math.exp(-step*13))
    dummy.walk(walk,amount)
    dummy.root.visible=c.show
    gem.position.set(0,2.62+.115*Math.sin(clock*1.54),gateZ)
    gem.rotation.y=clock*.56+.52
    const span=c.distance*Math.max(1,(c.mode===1?1.66:1.09)/cam.aspect)
    const offset=c.offset*Math.min(1,cam.aspect)*Math.min(1,span/6.8)
    target.set(pos.x+offset*cs,c.lift+pos.y,pos.z-offset*sn)
    dir.set(sn*Math.cos(c.pitch),Math.sin(c.pitch),cs*Math.cos(c.pitch))
    let reach=span
    if(c.mode!==1){
      ray.set(target,dir)
      for(const box of blocks)if(ray.intersectBox(box,hit)){
        const d=hit.distanceTo(target)
        if(d>1.1)reach=Math.min(reach,d-.11)
      }
    }
    eye.copy(target).addScaledVector(dir,reach)
    eye.y=Math.max(.55,eye.y)
    cam.position.copy(eye);cam.lookAt(target)
    light.draw(cam,clock,pos,c.show,c.lit,c.sun,islands,gem,amount>.003||dist>.0001)
  }
  function dispose(){
    const mats=new Set<T.Material>()
    scene.traverse(obj=>{
      if(obj instanceof T.Mesh){
        obj.geometry.dispose()
        mats.add(obj.material)
      }
    })
    mats.forEach(m=>m.dispose());light.dispose();renderer.dispose()
  }
  return {resize,update,dispose,exit(){controls.keys.clear()},controls,preset,reset,palette,pos,renderer}
}

// Same update/resize/dispose surface as Isekai's DimensionAdapter. The host owns the clock.
export function mount(canvas:HTMLCanvasElement){
  const {resize,update,dispose,exit}=createScene(canvas)
  return {resize,update,dispose,exit}
}
