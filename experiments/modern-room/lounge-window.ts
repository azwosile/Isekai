import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {Builder, crown} from './forms.ts'
import {glazing} from './surface-map.ts'
import {
  STONE as S, LIP as W, BRASS as A,
  BARK as B, FAR, ROCK, GUIDE as K, INSET as I,
  EDGE as E, MIST, SHINE as H, DEEP
} from './roomLight.ts'

// West elevation of the living room: real cut window opening, oak casing, woven curtains,
// rain-streaked glazing (in decor), distant coastal night city (in exterior), and a painterly
// WhiteTide tree outside the pane that casts dappled moonlight/sunlight onto the giant photo table.
export interface LoungeWindowOptions {
  readonly sharedFoliageGeo?: T.BufferGeometry | undefined
  readonly exteriorMat?: T.Material | undefined
  readonly foliageMat?: T.Material | undefined
}

export function loungeWindow(g:Builder, decor:T.Group, exterior:T.Group, mat:T.Material, options?:LoungeWindowOptions){
  const outside=new Builder()
  const {sin,cos,PI}=Math
  const box=(b:Builder,c:number,x:number,y:number,z:number,w:number,h:number,d:number,t=0,r=0)=>{
    if(r)b.add(new RoundedBoxGeometry(w,h,d,1,r),c,x,y,z,t)
    else b.box(c,x,y,z,w,h,d,t)
  }
  const cylinder=(b:Builder,c:number,x:number,y:number,z:number,r:number,h:number,t=0,steps=20)=>{
    b.disk(c,x,y,z,r,h,r,t,steps)
  }

  // Real cut plaster wall around the panoramic window opening (z: 5.05..10.18, y: 0.46..2.76).
  box(g,S,-4.56,1.43,4.545,.16,2.91,1.02,.08)   // north pier
  box(g,S,-4.56,1.43,10.72,.16,2.91,1.08,.08)   // south pier
  box(g,S,-4.56,.23,7.615,.16,.46,5.16,.08)     // wall below window sill
  box(g,S,-4.56,2.845,7.615,.16,.21,5.16,.08)   // wall header above window
  box(g,B,-4.455,.075,7.615,.06,.15,7.04,.12)
  box(g,W,-4.44,2.80,7.615,.08,.10,7.04,.14)

  // Deep oak window casing, sill, slender mullions and high transom.
  box(g,B,-4.34,.47,7.615,.38,.11,5.26,.22,.018)
  box(g,W,-4.42,2.75,7.615,.26,.09,5.22,.10,.014)
  box(g,B,-4.42,1.62,5.05,.24,2.30,.12,.14,.012)
  box(g,B,-4.42,1.62,10.18,.24,2.30,.12,.14,.012)
  for(const z of [5.14,6.76,8.46,10.09]){
    box(g,K,-4.43,1.62,z,.09,2.24,.048,.16,.006)
    box(g,A,-4.375,1.62,z,.010,2.18,.010,.15)
  }
  for(const y of [.56,2.26,2.69]){
    box(g,K,-4.43,y,7.615,.09,.048,5.08,.14,.006)
    if(y>1)box(g,A,-4.375,y,7.615,.010,.012,5.02,.16)
  }
  for(const z of [6.76,8.46])cylinder(g,A,-4.365,1.16,z,.020,.016,.18,16)
  box(g,I,-4.20,.415,7.615,.22,.06,5.24,.06,.010)
  box(g,E,-4.08,.435,7.615,.05,.045,5.12,-.24,.008)

  // Woven linen curtains gathered cleanly to the north and south flanks of the window.
  const curtain=(side:number)=>{
    const count=12
    for(let i=0;i<count;i++){
      const u=i/(count-1)
      const z=side<0?(4.78+u*.72):(9.72+u*.72)
      const fold=.042*sin(u*PI*3.4)
      const x=-4.19+.055*sin(u*PI*2.5)
      const y=1.55+.035*cos(u*PI*2)
      box(g,i%4===0?E:(i%3===0?I:W),x,y,z,.12+fold,2.44,.082,.09+.08*sin(u*PI),.016)
    }
  }
  curtain(-1);curtain(1)
  g.stem(A,[-4.16,2.77,4.58],[-4.16,2.77,10.64],.020,.020,.14)
  for(const z of [4.56,10.66])g.oval(A,-4.16,2.77,z,.034,.034,.034,.18,10,6)
  for(const z of [4.84,5.06,5.28,5.48,9.74,9.94,10.16,10.38]){
    g.add(new T.TorusGeometry(.034,.006,6,14).rotateY(PI/2),A,-4.16,2.755,z,.16)
  }
  for(const z of [5.46,9.76]){
    g.stem(B,[-4.24,1.38,z],[-4.08,1.38,z],.016,.012,.10)
    cylinder(g,A,-4.07,1.38,z,.024,.016,.18,16)
  }

  // Distant layered night-city skyline & coastal mountains outside the west window (no shadows).
  let seed=4187
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
  for(let row=0;row<3;row++){
    let z=-2
    for(let j=0;j<24&&z<22;j++){
      const depth=1.2+rand()*2.1, height=1.8+rand()*(2.4+row*1.8)+row*.8
      const x=-13.5-row*11-rand()*3.2
      const w=depth*.72
      outside.box(row===2?MIST:row?FAR:ROCK,x,height*.5-3.2,z,w,height+6.4,depth)
      outside.box(row?MIST:FAR,x,height+.04,z,w+.08,.09,depth+.08)
      if(row<2){
        for(let k=0;k<6;k++)for(let a=0;a<3;a++){
          const lit=rand()>.76
          outside.box(lit?H:DEEP,x+w*.5+.015,height-.38-k*.56,z+(a-1)*depth*.27,.03,.21,depth*.13,lit?2:.02)
        }
      }
      z+=depth+.65+rand()*.9
    }
  }
  outside.box(MIST,-32,-5.0,8,54,.06,58)
  for(let k=0;k<10;k++)outside.oval(MIST,-44-rand()*6,-.8,-2+k*3.2,5.5,2.4+rand()*4.2,4.8,0,10,6)

  // Painterly WhiteTide crown tree outside the west window (reuses shared crown geometry when provided!).
  const foliageMat=options?.foliageMat??mat
  let outsideTree:T.Mesh
  if(options?.sharedFoliageGeo){
    outsideTree=new T.Mesh(options.sharedFoliageGeo,foliageMat)
  }else{
    const canopy=new Builder()
    crown(canopy)
    outsideTree=canopy.build(foliageMat)
  }
  outsideTree.scale.set(.56,.54,.58)
  // Transform local (-8.5, 0, -4.9) after rotation.y = PI/2 -> (x, z) -> (z, -x) = (-4.9, +8.5), then offset to (-6.25, .15, 7.65).
  outsideTree.rotation.y=PI/2
  outsideTree.position.set(-6.25+4.9*.58,.15,7.65-8.5*.56)

  const outdoor=outside.build(options?.exteriorMat??mat)
  outdoor.castShadow=false
  outdoor.receiveShadow=false
  exterior.add(outdoor)

  glazing(decor,mat,-4.42,1.62,7.615,5.02,2.18,PI/2)
  return {outdoor,outsideTree}
}
