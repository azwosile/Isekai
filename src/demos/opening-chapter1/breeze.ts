import * as T from 'three'
import type { Studio } from '../passage-ep6/room.ts'
import { glow, sheet, smooth as S, star } from '../passage-ep6/passage/paper.ts'
import { ARCHIVE } from '../../world3d/tabletop-anchors.ts'

const { sin, cos, PI } = Math

// A pleated fan with a split crown, a short stem and a warmer underside.
function ginkgo() {
  const position: number[] = [], tint: number[] = [], triangles: number[] = []
  const n = 32
  for (let i=0; i<=n; i++) {
    const a = (i / n - 0.5) * 2.45
    const radius = 1 - .34 * Math.exp(-92*a*a) + .022*cos(a*24) - .095*a*a
    for (let k=0; k<=4; k++) {
      const f = k / 4, r = radius*f
      position.push(sin(a)*r, cos(a)*r-.44, r*(.12*cos(a*9)+.26*a*a)-.22*f*f)
      const warm = new T.Color(k===0 ? 0xf58024 : k===4 ? 0xffea8c : 0xffb631)
      warm.multiplyScalar(.86+.14*sin(18*a))
      tint.push(warm.r, warm.g, warm.b)
      if(i>0 && k>0){
        const j = i*5+k
        triangles.push(j-6,j-1,j,j-6,j,j-5)
      }
    }
  }
  const j = position.length/3
  position.push(-.025,-.42,0,.025,-.42,0,.115,-.94,.04,.083,-.94,.04)
  triangles.push(j,j+1,j+2,j,j+2,j+3)
  for(let i=0;i<4;i++)tint.push(1,.47,.045)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(position,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(tint,3))
  geo.setIndex(triangles)
  return geo
}

export function createBreeze(studio:Studio, origin:T.Vector3) {
  const root = new T.Group()
  root.name = 'Autumn on the worktable'
  studio.scene.add(root)
  studio.skip.push(root)
  const {shelf} = ARCHIVE
  const goal = new T.Vector3(shelf.x,shelf.y+.219,shelf.z+.018)
  const point = (x:number,y:number,z:number) => new T.Vector3(x,y,z).add(origin)
  const path = new T.CatmullRomCurve3([
    point(.045,.012,.43), point(.077,.087,.137), point(-.036,.2,-.154),
    point(.201,.216,-.486), point(.58,.34,-.91), point(.21,.62,-1.54),
    point(.08,.91,-2.04), goal.clone().add(new T.Vector3(.27,-.065,.27)),goal,
  ])
  function place(t:number,i:number,v:T.Vector3) {
    path.getPoint(t,v)
    const a=12*t+i*2.4
    const w=(.03+.053*t+.055*(i%3))*sin(PI*t)
    v.x+=w*cos(a)
    v.y+=w*.73*sin(a)+.021*sin(i*4.2+t*33)*sin(PI*t)
    v.z+=w*.56*sin(a-1.2)
  }
  const geometry = ginkgo()
  const leaves = Array.from({length:10},(_,i)=>{
    const mesh = new T.Mesh(geometry,new T.MeshBasicMaterial({
      color:i%3===0?0xffd188:0xffffef,vertexColors:true,side:T.DoubleSide,transparent:true,depthWrite:false
    }))
    root.add(mesh)
    return mesh
  })
  // Tapering streamers follow the leading leaves in world space.
  const ribbons = leaves.slice(0,3).map((_,i)=>{
    const geo = new T.BufferGeometry()
    const v = new T.BufferAttribute(new Float32Array(29*6),3).setUsage(T.DynamicDrawUsage)
    geo.setAttribute('position',v)
    const index = []
    for(let k=0;k<56;k+=2)index.push(k,k+1,k+2,k+1,k+3,k+2)
    geo.setIndex(index)
    const strip = new T.Mesh(geo,new T.MeshBasicMaterial({
      color:i===1?0x95f3ff:0xffda83,transparent:true,side:T.DoubleSide,
      depthWrite:false,blending:T.AdditiveBlending
    }))
    strip.frustumCulled = false
    root.add(strip)
    return {strip,v}
  })
  const brush = sheet(128,128)
  glow(brush,64,64,64,'#ffba537d')
  glow(brush,64,64,25,'#ffde83dc')
  star(brush,64,64,25,'#fffbd0',1.65)
  const tex = new T.CanvasTexture(brush.canvas)
  tex.colorSpace=T.SRGBColorSpace
  const mote = new T.SpriteMaterial({map:tex,transparent:true,depthWrite:false,blending:T.AdditiveBlending})
  const dust = Array.from({length:48},()=>{
    const sprite = new T.Sprite(mote)
    root.add(sprite)
    return sprite
  })
  const beacon = new T.Sprite(mote)
  root.add(beacon)
  beacon.position.copy(goal)
  const v = new T.Vector3()
  function update(t:number){
    root.visible = t>=0
    if(!root.visible)return
    // One unbroken gust. The small glint at the centre of the compass remains.
    const arrival=S(2.35,2.8,t)
    beacon.scale.setScalar(arrival*(.22+.44*(1-S(2.8,3.35,t))+.043*sin(t*3.24)))
    for(const [i,leaf] of leaves.entries()){
      const u=(t-i*.142)/(2.69+.13*(i%4))
      leaf.visible=u>=0 && u<1
      const ribbon=ribbons[i]
      if(ribbon)ribbon.strip.visible=leaf.visible
      if(!leaf.visible)continue
      place(u,i,leaf.position)
      const fade = S(0,.064,u)*(1-S(.81,1,u))
      leaf.material.opacity=fade
      leaf.rotation.set(t*3.6+i*2.8,t*5.5+i*1.7,1.9*sin(t*4+i))
      leaf.scale.setScalar((.016+.002*(i%4))*(1+2.9*u))
      if(ribbon){
        ribbon.strip.material.opacity=.52*fade
        for(let j=0;j<29;j++){
          const f=j/28
          place(Math.max(0,u-f*.149),i,v)
          const w=.0034*(1+u)*Math.pow(sin(PI*f),.76)
          ribbon.v.setXYZ(2*j,v.x-.4*w,v.y+w,v.z)
          ribbon.v.setXYZ(2*j+1,v.x+.4*w,v.y-w,v.z)
        }
        ribbon.v.needsUpdate=true
      }
    }
    for(const [i,spark] of dust.entries()){
      const f=(t-(i*.371)%1.72)/(2.76+.12*(i%5))
      spark.visible = f>=0 && f<1
      if(!spark.visible)continue
      place(f,i,spark.position)
      const glitter=.65+.35*sin(t*8.76+i*1.34)
      spark.scale.setScalar((.024+.082*f)*glitter*S(0,.1,f)*(1-S(.87,1,f)))
    }
  }
  update(-1)
  return {update}
}
