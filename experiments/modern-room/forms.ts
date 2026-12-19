import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {STONE,LIP,BRASS,TEAL,LEAF,BARK,GRASS,FAR,ROCK,CRYSTAL,GUIDE,INSET,EDGE,MIST,SHINE,DEEP} from './light.ts'

type Point=[number,number,number]
const {sin,cos,PI}=Math
const TAU=2*PI
// Merge objects with the same transform lifetime. A two-float attribute indexes the color ramp.
export class Builder {
  parts:T.BufferGeometry[]=[]
  add(g:T.BufferGeometry,c:number,x:number,y:number,z:number,tone=0){
    const a=g.index?g.toNonIndexed():g
    if(a!==g)g.dispose()
    a.deleteAttribute('uv')
    if(!a.attributes.normal)a.computeVertexNormals()
    const count=a.getAttribute('position').count
    const layer=new Float32Array(count*2)
    for(let i=0;i<count;i++){layer[2*i]=c;layer[2*i+1]=tone}
    a.setAttribute('finish',new T.BufferAttribute(layer,2))
    a.translate(x,y,z)
    this.parts.push(a)
    return a
  }
  box(c:number,x:number,y:number,z:number,w:number,h:number,l:number,tone=0){
    this.add(new T.BoxGeometry(w,h,l),c,x,y,z,tone)
  }
  disk(c:number,x:number,y:number,z:number,r:number,h:number,top=r,tone=0,steps=28){
    this.add(new T.CylinderGeometry(top,r,h,steps),c,x,y,z,tone)
  }
  oval(c:number,x:number,y:number,z:number,w:number,h:number,l:number,tone=0,wSeg=14,hSeg=10){
    this.add(new T.SphereGeometry(1,wSeg,hSeg).scale(w,h,l),c,x,y,z,tone)
  }
  stem(c:number,a:Point,b:Point,r:number,s:number,tone=0,steps=10){
    const dir=new T.Vector3(...b).sub(new T.Vector3(...a))
    const g=new T.CylinderGeometry(s,r,dir.length(),steps)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize()))
    this.add(g,c,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,tone)
  }
  relief(c:number,x:number,y:number,z:number,points:[number,number][],depth:number,tone=0){
    const shape=new T.Shape(points.map(([a,b])=>new T.Vector2(a,b)))
    this.add(new T.ExtrudeGeometry(shape,{bevelEnabled:false,depth,steps:1}),c,x,y,z-depth/2,tone)
  }
  arc(c:number,x:number,y:number,z:number,r:number,band:number,depth:number,tone=0){
    const points:[number,number][]=[]
    for(let j=0;j<=96;j++)points.push([r*cos(j*PI/96),r*sin(j*PI/96)])
    for(let j=96;j>=0;j--)points.push([(r-band)*cos(j*PI/96),(r-band)*sin(j*PI/96)])
    this.relief(c,x,y,z,points,depth,tone)
  }
  seal(c:number,x:number,y:number,z:number,w:number,h:number,tone=0){
    const points:[number,number][]=[]
    for(let i=0;i<8;i++){
      const radius=i%2?.27:1
      points.push([w*radius*cos(i*PI/4),h*radius*sin(i*PI/4)])
    }
    this.relief(c,x,y,z,points,.034,tone)
  }
  build(mat:T.Material){
    const g=mergeGeometries(this.parts)
    this.parts.forEach(part=>part.dispose());this.parts=[]
    return new T.Mesh(g,mat)
  }
}
let seed=572
function random(){return ((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296}
export function petal(b:Builder,origin:Point,c:number,angle:number,incline:number,length:number,width:number,tone:number,doubleSided=false){
  const [x,y,z]=origin
  const g=new T.BufferGeometry()
  const points:number[]=[]
  function point(t:number,d:number):Point{
    const reach=t*length*cos(incline)
    return [reach*cos(angle)-sin(angle)*d,t*length*sin(incline)+.13*length*sin(PI*t)-Math.abs(d)*.48,reach*sin(angle)+cos(angle)*d]
  }
  const base=point(0,0),a=point(.43,-width),b1=point(.43,width),ridge=point(.59,0),end=point(1,0)
  points.push(...base,...a,...ridge,...base,...ridge,...b1,...ridge,...a,...end,...ridge,...end,...b1)
  if(doubleSided){
    points.push(...base,...ridge,...a,...base,...b1,...ridge,...ridge,...end,...a,...ridge,...b1,...end)
  }
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  b.add(g,c,x,y,z,tone)
}
function tree(b:Builder){
  // A single leaning tree on its own terrace. Large overlapping masses keep the canopy legible.
  const x=-8.5,z=-4.9
  const trunk:Point[]=[[x-.35,0,z],[x-.11,.87,z],[x-.32,1.8,z],[x+.15,2.85,z],[x+.79,3.52,z],[x+.99,4.06,z]]
  function branch(steps:Point[],w:number){
    for(let j=1;j<steps.length;j++){
      const r=w*(steps.length-j)/(steps.length-1)
      b.stem(BARK,steps[j-1]!,steps[j]!,r,Math.max(.03,r-w/(steps.length-1)),0,8)
      b.oval(BARK,...steps[j-1]!,r,r,r,0,8,5)
    }
  }
  branch(trunk,.37)
  branch([trunk[1]!,[x-.91,1.95,z-.05],[x-1.93,2.49,z-.18],[x-2.13,3.27,z-.16]],.23)
  branch([trunk[2]!,[x+.62,2.14,z+.04],[x+1.34,2.2,z+.16],[x+1.94,2.9,z+.28]],.199)
  branch([trunk[3]!,[x-.62,3.05,z+.1],[x-.92,4.14,z+.24]],.13)
  branch([[x+.6,2.16,z],[x+1.03,2.83,z],[x+1.34,3.1,z]],.099)
  for(let i=0;i<7;i++){
    const a=TAU*i/7+.23
    b.stem(BARK,trunk[1]!,[x-.45+cos(a)*.841,.01,z+sin(a)*.841],.236,.012,0,8)
  }
  for(const [u,h,v,r] of [
    [-2.19,3.03,.03,1.2],[-1.21,3.54,-.15,1.42],[-.02,4.03,-.33,1.6],
    [.84,4.47,.07,1.44],[1.95,3.97,.02,1.12],[2.33,2.95,.27,1.06],
    [1.23,3.14,.69,.93],[-1.22,3.26,.78,.92],[-2.83,2.88,.18,.63],
  ] as const){
    b.oval(LEAF,x+u,h,z+v,r,.55*r,r*.9,-.024,10,6)
    // Broad clusters interrupt the silhouette and catch the rim of the sun.
    for(let j=0;j<26;j++){
      const a=random()*TAU,d=Math.sqrt(random())
      const rad=(.095+random()*.14)*r
      const uu=x+u+r*cos(a)*d, vv=z+v+r*.94*sin(a)*d, yy=h+r*(.52*(random()-.39)+.42*(1.-d))
      const c=.07+random()*.27
      b.add(new T.IcosahedronGeometry(1,0).scale(rad*1.73,rad*.96,rad*1.12).rotateZ(random()-.5),LEAF,uu,yy,vv,c)
      for(let l=0;l<3;l++){
        const angle=random()*TAU
        petal(b,[uu+rad*cos(angle),yy,vv+rad*sin(angle)],LEAF,angle,random()*1.3-.75,rad*1.52,rad*.58,c+random()*.1)
      }
    }
    b.oval(LEAF,x+u+.19*r,h+.32*r,z+v+.16*r,r*.72,r*.399,r*.699,.086,10,6)
    b.oval(LEAF,x+u-.48*r,h+.095*r,z+v+.21*r,r*.62,r*.328,r*.573,.017,10,6)
    for(let i=0;i<4;i++){
      const a=(i/3+.075*cos(19*u+i*3))*PI
      const size=(.208+.051*sin(31*a))*r
      const g=new T.SphereGeometry(1,8,6).scale(size*1.34,size*.84,size).rotateZ(.43*cos(a))
      b.add(g,LEAF,x+u+.891*r*cos(a),h+(.51*sin(a)-.045)*r,z+v+.398*r,.026)
    }
  }
}
export function crown(b:Builder){seed=572;tree(b)}
export function mannequin(mat:T.Material){
  const b=new Builder(),root=new T.Group(),body=new T.Group()
  root.add(body)
  b.oval(GUIDE,0,1.53,0,.152,.193,.155,1)
  b.disk(GUIDE,0,1.344,0,.082,.17)
  b.oval(GUIDE,0,1.096,0,.203,.277,.132,.06)
  b.oval(GUIDE,0,.894,0,.164,.164,.119,.04)
  body.add(b.build(mat))
  const limbs:T.Mesh[]=[]
  for(const s of [-1,1]){
    b.add(new T.CapsuleGeometry(.067,.458,8,18),GUIDE,0,-.232,0,-.09)
    const arm=b.build(mat)
    arm.position.set(s*.208,1.212,0);arm.rotation.z=s*.092;body.add(arm)
    b.add(new T.CapsuleGeometry(.083,.647,8,18),GUIDE,0,-.323,0,-.162)
    b.oval(GUIDE,0,-.705,.045,.084,.079,.139,-.19)
    const leg=b.build(mat)
    leg.position.set(s*.099,.784,0)
    root.add(leg);limbs.push(arm,leg)
  }
  function walk(phase:number,moving:number){
    const k=sin(phase)*moving
    limbs.forEach((part,i)=>{part.rotation.x=(i===0||i===3?1:-1)*.46*k})
    body.position.y=Math.abs(k)*.038
  }
  return {root,walk}
}
