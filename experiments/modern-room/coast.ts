import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {STONE,LIP,BRASS,TEAL,LEAF,BARK,GRASS,FAR,ROCK,CRYSTAL,GUIDE,INSET,EDGE,MIST,SHINE,DEEP} from './light.ts'

type Point=[number,number,number]
const {sin,cos,PI}=Math
const TAU=2*PI
// Merge objects with the same transform lifetime. A two-float attribute indexes the color ramp.
class Builder {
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
  disk(c:number,x:number,y:number,z:number,r:number,h:number,top=r,tone=0,steps=64){
    this.add(new T.CylinderGeometry(top,r,h,steps),c,x,y,z,tone)
  }
  oval(c:number,x:number,y:number,z:number,w:number,h:number,l:number,tone=0){
    this.add(new T.SphereGeometry(1,26,16).scale(w,h,l),c,x,y,z,tone)
  }
  stem(c:number,a:Point,b:Point,r:number,s:number,tone=0){
    const dir=new T.Vector3(...b).sub(new T.Vector3(...a))
    const g=new T.CylinderGeometry(s,r,dir.length(),14)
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
export const gateZ=-9.6
function gate(b:Builder){
  const z=gateZ,y=3.55
  // Three concentric mouldings, with a narrow brass edge along the inner curve.
  b.arc(STONE,0,y,z,3.52,.78,1.22,.07)
  b.arc(LIP,0,y,z,3.58,.14,1.36,.12)
  b.arc(INSET,0,y,z,3.27,.102,1.255,.04)
  b.arc(LIP,0,y,z,2.91,.23,1.36,.1)
  b.arc(BRASS,0,y,z,2.706,.062,1.39,.08)
  for(const s of [-1,1]){
    const x=s*3.13
    b.box(STONE,x,y/2,z,.78,y,1.22)
    b.box(LIP,s*3.51,y/2,z,.14,y,1.36,.12)
    b.box(LIP,s*2.795,y/2,z,.23,y,1.36,.14)
    b.box(BRASS,s*2.676,y/2,z,.063,y,1.39)
    b.box(INSET,s*3.219,y/2,z,.103,y,1.25)
    b.box(EDGE,x,.27,z,1.19,.52,1.54)
    b.box(STONE,x,.595,z,1.27,.16,1.69)
    b.box(LIP,x,.727,z,1.09,.13,1.54)
    b.box(BRASS,x,.831,z,.91,.065,1.46)
    b.box(LIP,x,y,z,1.03,.22,1.57,.12)
    b.box(BRASS,x,y-.164,z,.96,.085,1.4,.1)
    // Vertical pennants terminate in a small inverted point.
    for(const side of [1,-1]){
      const v=z+side*.724
      b.relief(TEAL,x,3.32,v,[[-.239,0],[.239,0],[.239,-1.65],[0,-1.96],[-.239,-1.65]],.046)
      b.seal(BRASS,x,2.79,v+side*.033,.158,.301,.36)
      b.box(BRASS,x,2.13,v+side*.029,.021,.68,.013,.37)
    }
    b.relief(LIP,0,y+3.15,z+s*.73,[[-.25,.49],[.25,.49],[.18,-.18],[0,-.43],[-.18,-.18]],.24)
    b.seal(BRASS,0,y+3.28,z+s*.863,.167,.266,.09)
  }
  // A low plinth and one floating marker.
  b.disk(EDGE,0,.248,z,1.46,.19,1.35)
  b.disk(BRASS,0,.36,z,1.35,.052,1.35)
  b.disk(LIP,0,.437,z,1.42,.105,1.42)
  b.disk(TEAL,0,.498,z,1.05,.02)
  b.disk(LIP,0,.513,z,.96,.02)
  b.add(new T.TorusGeometry(1.37,.044,12,112),BRASS,0,2.62,z,.13)
  for(let i=0;i<4;i++)b.seal(SHINE,sin(i*PI*.5)*1.37,2.62+cos(i*PI*.5)*1.37,z,.119,.192)
  b.stem(BRASS,[0,.52,z],[0,1.25,z],.052,.031)
  b.add(new T.TorusGeometry(1.508,.014,8,112),BRASS,0,2.62,z,.11)
  for(const s of [-1,1]){
    const x=s*3.13
    // Carved bands and pendants sit well above the player's line of sight.
    b.box(STONE,x,3.82,z,1.18,.168,1.481,.07)
    b.box(BRASS,x,3.729,z,1.117,.033,1.463)
    b.box(INSET,x,1.036,z,.89,.138,1.425)
    for(const facing of [-1,1]){
      const v=z+.754*facing
      for(let j=0;j<3;j++){
        const a=.292+j*.186
        const u=s*2.66*cos(a),h=y+2.66*sin(a)
        const drop=.58-.105*j
        b.stem(BRASS,[u,h+.15,v],[u,h-drop,v],.017,.012)
        b.add(new T.OctahedronGeometry(1).scale(.065,.167,.065),BRASS,u,h-drop,v,.28)
      }
      for(let j=0;j<3;j++){
        const a=.29+j*.447
        const u=s*3.126*cos(a),h=y+3.126*sin(a)
        b.add(new T.BoxGeometry(.209,.209,.061).rotateZ(a*s+PI/4),BRASS,u,h,z+.641*facing)
      }
    }
    b.box(LIP,x,.18,z,1.46,.279,1.86,.12)
  }
}
function deck(b:Builder){
  // A continuous flush path with shallow joints and a pair of inlaid borders.
  b.box(EDGE,0,-.515,0,6.55,.8,26)
  b.box(LIP,0,-.19,0,6.76,.18,26)
  for(let i=0;i<13;i++)b.box(STONE,0,-.064,-12+i*2,6.4,.128,2,(i%3)*.012)
  for(const s of [-1,1]){
    b.box(INSET,2.46*s,.001,0,.11,.006,26,.15)
    b.box(BRASS,2.55*s,.003,0,.035,.006,26,.12)
    b.box(LIP,s*3.20,.01,0,.35,.28,26,.16)
    for(const z of [-5.6,1.6,8.8]){
      const x=s*3.18
      b.box(EDGE,x,.23,z,.62,.42,.62)
      b.box(STONE,x,.526,z,.455,.37,.455)
      b.box(BRASS,x,.722,z,.465,.065,.465)
      b.box(LIP,x,.8,z,.562,.114,.562,.12)
      b.box(LIP,x,.891,z,.38,.079,.38,.18)
      b.disk(BRASS,x,.988,z,.184,.128,.128,0,8)
      b.disk(TEAL,x,1.071,z,.213,.076,.171,0,8)
      b.disk(SHINE,x,1.266,z,.138,.354,.178,2,8)
      for(const u of [-1,1])for(const v of [-1,1])
        b.stem(BRASS,[x+.102*u,1.08,z+.102*v],[x+.135*u,1.46,z+.135*v],.015,.023)
      b.disk(BRASS,x,1.45,z,.228,.045,.209,0,8)
      b.disk(TEAL,x,1.537,z,.237,.151,.086,0,8)
      b.disk(BRASS,x,1.692,z,.061,.19,0,.13,8)
    }
    for(const z of [-10,-5,0,5,10]){
      b.disk(EDGE,3.02*s,-1.21,z,.35,1.19,.49)
    }
  }
  for(const z of [-9.6,10]){
    b.disk(EDGE,0,-1.32,z,4.63,1.64,4.87)
    b.disk(LIP,0,-.489,z,5.09,.245,5.09)
    b.disk(EDGE,0,-.293,z,4.99,.145,4.99)
    b.disk(STONE,0,-.188,z,5.07,.364,5.07,.023)
  }
  // A compass rose gives a single scale cue at the start of the path.
  const z0=6.22
  for(const r of [1.84,1.668]) b.add(new T.RingGeometry(r-.042,r,120).rotateX(-PI*.5),INSET,0,.008,z0,.17)
  const compass=new T.Shape()
  for(let i=0;i<16;i++){
    const a=TAU*i/16,r=i%2?.37:i%4?.94:1.55
    if(!i)compass.moveTo(r,0)
    else compass.lineTo(cos(a)*r,sin(a)*r)
  }
  b.add(new T.ShapeGeometry(compass).rotateX(-PI*.5),INSET,0,.009,z0,.1)
  for(let j=0;j<16;j++){
    const a=j*PI/8
    const geom=new T.BoxGeometry(.111,.015,.111).rotateY(PI*.25-a)
    b.add(geom,BRASS,1.754*cos(a),.013,z0+1.754*sin(a),.11)
  }
  b.disk(LIP,0,.013,z0,.217,.005)
  b.disk(BRASS,0,.02,z0,.132,.005)
  b.disk(EDGE,0,.049,gateZ,4.29,.108)
  b.disk(LIP,0,.139,gateZ,4.11,.084)
  b.add(new T.RingGeometry(3.68,3.75,112).rotateX(-PI*.5),INSET,0,.184,gateZ)
}
let seed=572
function random(){return ((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296}
function petal(b:Builder,origin:Point,c:number,angle:number,incline:number,length:number,width:number,tone:number){
  const [x,y,z]=origin
  const g=new T.BufferGeometry()
  const points:number[]=[]
  function point(t:number,d:number):Point{
    const reach=t*length*cos(incline)
    return [reach*cos(angle)-sin(angle)*d,t*length*sin(incline)+.13*length*sin(PI*t)-Math.abs(d)*.48,reach*sin(angle)+cos(angle)*d]
  }
  const base=point(0,0),a=point(.43,-width),b1=point(.43,width),ridge=point(.59,0),end=point(1,0)
  points.push(...base,...a,...ridge,...base,...ridge,...b1,...ridge,...a,...end,...ridge,...end,...b1)
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  b.add(g,c,x,y,z,tone)
}
function spray(b:Builder,x:number,y:number,z:number,r:number,flower:boolean){
  const a=random()*TAU
  for(let i=0;i<9;i++){
    const size=r*(.37+.72*random())
    petal(b,[x,y,z],GRASS,a+i*2.4,.41+.92*random(),size,size*.21,random()*.27-.092)
  }
  if(!flower)return
  const top:Point=[x+.061*cos(a),y+r*.78,z+.05*sin(a)]
  b.stem(GRASS,[x,y,z],top,.012,.007)
  for(let j=0;j<5;j++)petal(b,top,SHINE,a+j*TAU/5,.44+.26*random(),.081,.039,-.55)
  b.add(new T.IcosahedronGeometry(.037),BRASS,top[0],top[1]+.028,top[2],.36)
}
function flowers(b:Builder){
  let seed=35
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
  for(const side of [-1,1]){
    for(const z of [1.55,-5.5,8.84]){
      for(let j=0;j<27;j++){
        const along=(j%2?1:-1)*(.054+1.51*rand())
        const x=side*(2.74+rand()*.43)
        const r=(.23+.58*rand())*(1.-.39*Math.abs(along))
        spray(b,x,.014,z+along,r,j%4===0)
      }
    }
  }
}
function tree(b:Builder){
  // A single leaning tree on its own terrace. Large overlapping masses keep the canopy legible.
  const x=-8.5,z=-4.9
  b.disk(EDGE,x,-1.04,z,3.38,1.7,3.72,0)
  b.disk(STONE,x,-.201,z,3.82,.28,3.82,.21)
  b.disk(GRASS,x,-.06,z,3.48,.16,3.38,.089)
  const trunk:Point[]=[[x-.35,0,z],[x-.11,.87,z],[x-.32,1.8,z],[x+.15,2.85,z],[x+.79,3.52,z],[x+.99,4.06,z]]
  function branch(steps:Point[],w:number){
    for(let j=1;j<steps.length;j++){
      const r=w*(steps.length-j)/(steps.length-1)
      b.stem(BARK,steps[j-1]!,steps[j]!,r,Math.max(.03,r-w/(steps.length-1)))
      b.oval(BARK,...steps[j-1]!,r,r,r)
    }
  }
  branch(trunk,.37)
  branch([trunk[1]!,[x-.91,1.95,z-.05],[x-1.93,2.49,z-.18],[x-2.13,3.27,z-.16]],.23)
  branch([trunk[2]!,[x+.62,2.14,z+.04],[x+1.34,2.2,z+.16],[x+1.94,2.9,z+.28]],.199)
  branch([trunk[3]!,[x-.62,3.05,z+.1],[x-.92,4.14,z+.24]],.13)
  branch([[x+.6,2.16,z],[x+1.03,2.83,z],[x+1.34,3.1,z]],.099)
  for(let i=0;i<7;i++){
    const a=TAU*i/7+.23
    b.stem(BARK,trunk[1]!,[x-.45+cos(a)*.841,.01,z+sin(a)*.841],.236,.012)
  }
  for(const [u,h,v,r] of [
    [-2.19,3.03,.03,1.2],[-1.21,3.54,-.15,1.42],[-.02,4.03,-.33,1.6],
    [.84,4.47,.07,1.44],[1.95,3.97,.02,1.12],[2.33,2.95,.27,1.06],
    [1.23,3.14,.69,.93],[-1.22,3.26,.78,.92],[-2.83,2.88,.18,.63],
  ] as const){
    b.oval(LEAF,x+u,h,z+v,r,.55*r,r*.9,-.024)
    // Broad clusters interrupt the silhouette and catch the rim of the sun.
    for(let j=0;j<66;j++){
      const a=random()*TAU,d=Math.sqrt(random())
      const rad=(.079+random()*.123)*r
      const uu=x+u+r*cos(a)*d, vv=z+v+r*.94*sin(a)*d, yy=h+r*(.52*(random()-.39)+.42*(1.-d))
      const c=.07+random()*.27
      b.add(new T.IcosahedronGeometry(1,0).scale(rad*1.73,rad*.96,rad*1.12).rotateZ(random()-.5),LEAF,uu,yy,vv,c)
      for(let l=0;l<6;l++){
        const angle=random()*TAU
        petal(b,[uu+rad*cos(angle),yy,vv+rad*sin(angle)],LEAF,angle,random()*1.3-.75,rad*1.45,rad*.54,c+random()*.1)
      }
    }
    b.oval(LEAF,x+u+.19*r,h+.32*r,z+v+.16*r,r*.72,r*.399,r*.699,.086)
    b.oval(LEAF,x+u-.48*r,h+.095*r,z+v+.21*r,r*.62,r*.328,r*.573,.017)
    for(let i=0;i<4;i++){
      const a=(i/3+.075*cos(19*u+i*3))*PI
      const size=(.208+.051*sin(31*a))*r
      const g=new T.SphereGeometry(1,12,8).scale(size*1.34,size*.84,size).rotateZ(.43*cos(a))
      b.add(g,LEAF,x+u+.891*r*cos(a),h+(.51*sin(a)-.045)*r,z+v+.398*r,.026)
    }
  }
  for(let i=0;i<67;i++){
    const t=TAU*i/67
    const d=2.81+random()*.47
    spray(b,x+cos(t)*d,.028,z+sin(t)*d,.27+random()*.48,i%3===0)
  }
  for(let i=0;i<9;i++){
    const a=TAU*i/9
    const u=x+2.52*cos(a),v=z+2.47*sin(a)
    if(i>1&&i<4)continue
    b.oval(GRASS,u,.115,v,.65,.38+.15*cos(a*4),.623)
    b.oval(GRASS,u+.39,.059,v+.31,.42,.301,.44,.07)
    b.oval(GRASS,u-.32,.102,v+.35,.36,.234,.36,-.09)
  }
}
function background(b:Builder){
  // Only the broad aqueduct, lookout and cove silhouettes survive distance.
  function lighthouse(x:number,z:number,h:number,r:number){
    b.disk(ROCK,x,-.33,z,r*2.44,3.14,r*2.13,0,11)
    b.disk(FAR,x,1.31,z,r*2.29,.28,r*2.32)
    b.disk(FAR,x,h*.5+1.33,z,r,h,r*.72)
    b.disk(MIST,x,h+1.34,z,r*.76,.6,r*1.09)
    b.disk(FAR,x,h+1.78,z,r*1.12,.3)
    for(let j=0;j<8;j++){
      b.disk(FAR,x+r*.723*cos(j*TAU/8),h+3.01,z+r*.723*sin(j*TAU/8),r*.082,2.54)
    }
    b.disk(SHINE,x,h+2.92,z,r*.41,1.64,r*.41,2)
    b.disk(MIST,x,h+4.22,z,r*1.039,.29)
    b.disk(DEEP,x,h+5.89,z,r*1.117,3.1,.07)
    b.disk(FAR,x,h+7.633,z,.073,1.31)
  }
  // A few distant pairs of wings provide scale in the otherwise open sky.
  for(const [x,y,z,w] of [[-9,10,-32,.87],[-6.2,10.84,-30,.53],[-4,10.26,-33,.49],[7.35,8.79,-29,.78],[9.084,8.37,-31,.45]] as const){
    for(const s of [-1,1]){
      b.relief(DEEP,x,y,z,[[0,0],[w*s*.35,.27*w],[w*s,.39*w],[.47*w*s,.18*w],[0,-.078*w]],.063,-.265)
    }
  }
  lighthouse(21.25,-37,6.1,1.66)
  lighthouse(-27,41,5.76,2.14)
  function viaduct(x:number,z:number,n:number,step:number){
    for(let j=0;j<=n;j++){
      const u=x+j*step
      b.box(FAR,u,-.18,z,.905,5.095,1.25)
      if(j===n)break
      const xx=u+step/2,r=step/2-.419
      const points:[number,number][]=[[-r,3.17],[r,3.17]]
      for(let i=0;i<=38;i++)points.push([r*cos(i*PI/38),2.52*sin(i*PI/38)])
      b.relief(FAR,xx,-.812,z,points,1.21)
      b.box(MIST,xx,2.44,z,step,.23,1.52)
    }
  }
  viaduct(-60.35,-37.7,12,10.2)
  viaduct(-61.6,43.3,13,9.4)
  for(let i=0;i<26;i++){
    const t=i*TAU/26+.017
    const r=66+11*sin(7*t)+6*cos(19*t),h=2+11*Math.pow(.5+.5*sin(5*t+.31),2)+4*sin(13*t)
    const x=sin(t)*r,z=-cos(t)*r
    const H=Math.max(.92,h*.68)
    const crest=new T.LatheGeometry([
      new T.Vector2(12,-3),new T.Vector2(9.22,0),new T.Vector2(5.38,H*.46),
      new T.Vector2(3.43,H*.82),new T.Vector2(2.37,H*.97),new T.Vector2(1,H),new T.Vector2(0,H+.022)],12)
    const attr=crest.getAttribute('position')
    for(let j=0;j<attr.count;j++){
      attr.setX(j,attr.getX(j)+attr.getY(j)*.34*cos(t*3.))
    }
    crest.computeVertexNormals()
    b.add(crest,ROCK,x,-1,z)
    b.oval(MIST,x+9*sin(t)+6,-6,z-10*cos(t),11.32,Math.max(5,h*.85+5),10)
  }
}
export function coast(mat:T.Material){
  const b=new Builder()
  seed=572;deck(b);flowers(b);gate(b);tree(b)
  const city=b.build(mat)
  background(b)
  const islands=b.build(mat)
  b.add(new T.OctahedronGeometry(1).scale(.506,.934,.506),CRYSTAL,0,0,0)
  for(const s of [-1,1]) b.add(new T.OctahedronGeometry(1).scale(.113,.215,.113),BRASS,0,s*.793,0,.16)
  const gem=b.build(mat)
  return {city,islands,gem}
}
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
