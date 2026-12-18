import * as T from 'three'
import {Builder, petal} from './forms.ts'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {STONE as S, LIP as W, BRASS as A, TEAL as Q, LEAF as L, BARK as B, GRASS as G, CRYSTAL as C, GUIDE as K, INSET as I, EDGE as E, SHINE as H} from './roomLight.ts'

// Furniture, rear feature wall, north photo pinboard, botanical plants, and corner Giant 3D Printer station.
export function furnish(g:Builder){
  const {sin,cos,PI}=Math
  const box=(c:number,x:number,y:number,z:number,w:number,h:number,d:number,t=0,r=0)=>{
    const geo=r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d)
    g.add(geo,c,x,y,z,t)
  }
  const disk=(c:number,x:number,y:number,z:number,r:number,h:number,top=r,t=0,steps=28)=>g.disk(c,x,y,z,r,h,top,t,steps)
  const stem=(c:number,a:[number,number,number],b:[number,number,number],r:number,s:number,t=0)=>g.stem(c,a,b,r,s,t)
  const line=(c:number,pts:[number,number,number][],r:number,t=0)=>
    g.add(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(v=>new T.Vector3(...v))),pts.length*6,r,7),c,0,0,0,t)

  // Rear south wall with quiet limewash plaster, oak dado, and vertical molding ribs.
  box(S,0,1.46,11.17,9.2,2.96,.18,.04)
  box(B,0,.075,11.05,8.96,.15,.08,.12,.008)
  box(W,0,.22,11.06,8.92,.06,.05,.15,.004)
  for(const x of [-4.06,-3.11,-2.16,-1.21,-.26,.69,1.64,2.59,3.54,4.06]){
    box(E,x,1.47,11.06,.022,2.38,.038,.20,.006)
  }
  box(W,0,2.80,11.05,8.96,.10,.09,.15,.008)

  // Large framed coastal-sunset relief artwork on the south wall.
  box(B,-.43,1.92,11.03,3.36,1.56,.09,.08,.020)
  box(A,-.43,1.92,10.975,3.18,1.39,.03,.24,.010)
  box(W,-.43,1.92,10.955,2.98,1.20,.022,.32,.005)
  g.relief(Q,-.43,1.91,10.938,[[-1.45,-.56],[-1.36,-.18],[-1.08,.04],[-.71,-.08],[-.29,.24],[.06,.09],[.44,.28],[.85,.06],[1.45,.34],[1.45,-.56]],.014,-.16)
  g.relief(A,-.43,1.91,10.922,[[-1.45,-.56],[-1.45,-.21],[-1.00,-.10],[-.70,-.25],[-.26,-.02],[.09,-.16],[.48,.02],[.90,-.10],[1.45,.06],[1.45,-.56]],.011,.18)
  g.relief(L,-.43,1.91,10.908,[[-1.45,-.56],[-1.45,-.39],[-1.12,-.34],[-.85,-.42],[-.52,-.31],[-.18,-.44],[.14,-.33],[.52,-.41],[.92,-.30],[1.45,-.38],[1.45,-.56]],.008,-.73)
  for(const [x,y,r] of [[-.98,2.34,.052],[-.77,2.46,.035],[-.55,2.33,.044],[-.25,2.43,.028],[.06,2.28,.046]] as const){
    g.add(new T.CylinderGeometry(r,r,.012,24).rotateX(PI/2),H,x,y,10.896,2)
  }

  // North wall Photo Archive Pinboard & Warm Fairy Lights (x: -1.35..+1.15, z = 4.14, facing +Z).
  // Ties the giant photo table's theme onto the north wall between the Giant 3D Printer and the doorway!
  const bx=-.12, bz=4.148
  box(B,bx,1.62,bz,2.24,1.18,.055,.08,.014)
  box(I,bx,1.62,bz+.024,2.10,1.04,.022,.04,.005) // muted woven linen cork-board backing
  // Two horizontal brass hanging wires with clipped Polaroid notes & red-string clue connections!
  for(const wy of [1.88,1.38]){
    stem(A,[bx-.98,wy,bz+.044],[bx+.98,wy,bz+.044],.005,.005,.18)
    for(let k=0;k<7;k++){
      const px=bx-.81+k*.27+(k%2-.5)*.03
      const tilt=(k%3-1)*.08
      const card=new RoundedBoxGeometry(.18,.22,.008,2,.002).rotateZ(tilt)
      g.add(card,W,px,wy-.12,bz+.048,.34)
      const pic=new T.BoxGeometry(.145,.140,.005).rotateZ(tilt)
      g.add(pic,[Q,L,A,E,G,Q,L][(k+Math.round(wy*5))%7]!,px,wy-.102,bz+.053,(k%3===1?-.72:-.12))
      box(A,px,wy+.002,bz+.054,.014,.028,.012,.22,.002) // brass clip
    }
  }
  // Diagonal clue thread connecting pinned Polaroids + warm fairy light garland arching across top!
  line(L,[[bx-.81,1.76,bz+.056],[bx-.24,1.28,bz+.056],[bx+.30,1.74,bz+.056],[bx+.78,1.30,bz+.056]],.0035,-.74)
  line(K,[[bx-1.15,2.30,bz+.05],[bx-.45,2.19,bz+.05],[bx+.25,2.20,bz+.05],[bx+1.10,2.32,bz+.05]],.005)
  for(let k=0;k<9;k++){
    const u=k/8, lx=bx-1.08+u*2.14, ly=2.29-.10*sin(u*PI)
    disk(A,lx,ly-.02,bz+.052,.010,.032,.010,.18,12)
    g.oval(H,lx,ly-.048,bz+.052,.022,.030,.022,2)
  }

  // Tailored Mid-Century Woven-Linen Sofa grounded on oak legs (clean cushions, arm-draped throw).
  for(const sx of [-1.52,-.22,.58,1.88])for(const sz of [9.82,10.72]){
    disk(B,sx,.11,sz,.034,.22,.044,-.08,16)
    disk(A,sx,.022,sz,.036,.044,.036,.12,16)
  }
  box(B,.18,.26,10.27,3.62,.11,1.02,-.14,.03) // solid oak plinth rail
  box(Q,.18,.44,10.29,3.44,.25,.92,-.20,.06) // upholstered lower seat deck
  box(Q,.18,.98,10.72,3.66,.86,.18,-.18,.07) // upholstered outer back frame
  // Three deep, plush seat cushions sitting flush on top of the deck + three angled backrest cushions.
  for(const x of [-.98,.18,1.34]){
    box(Q,x,.64,10.22,1.11,.20,.82,-.14,.068)
    const back=new RoundedBoxGeometry(1.09,.48,.22,2,.075).rotateX(.14)
    g.add(back,E,x,.96,10.56,-.26)
  }
  // Sculpted oak & upholstered armrests.
  for(const x of [-1.62,1.98]){
    box(B,x,.56,10.26,.14,.62,.98,.16,.022)
    box(Q,x,.86,10.26,.18,.16,.94,-.18,.055)
  }
  // Accent pillows (terracotta & cream woven linen).
  for(const [x,c,t,rot] of [[-1.24,L,-.76,.16],[.18,W,.16,-.03],[1.54,L,-.74,-.16]] as const){
    const pillow=new RoundedBoxGeometry(.44,.38,.15,3,.065).rotateX(.22).rotateZ(rot)
    g.add(pillow,c,x,.94,10.38,t)
  }
  // Woven throw blanket draped cleanly over the right armrest (x = 1.98).
  box(W,1.98,.95,10.10,.22,.038,.52,.16,.014)  // top wrap over arm
  box(W,2.08,.68,10.10,.038,.54,.50,.15,.012)  // outer drape down side
  box(W,1.87,.74,10.10,.035,.40,.48,.16,.012)  // inner drape into seat
  box(E,2.09,.44,10.10,.028,.055,.50,-.26,.008) // woven trim stripe

  // Reading armchair and footstool in the south-east corner, grounded on oak legs.
  for(const sx of [2.88,4.06])for(const sz of [10.05,10.76]){
    disk(B,sx,.11,sz,.030,.22,.040,-.08,16)
    disk(A,sx,.020,sz,.032,.040,.032,.12,16)
  }
  box(B,3.47,.25,10.41,1.34,.10,.86,-.14,.03)
  box(Q,3.47,.52,10.40,1.34,.44,.84,-.20,.085)
  box(Q,3.47,1.02,10.72,1.38,.66,.20,-.18,.08)
  for(const x of [2.84,4.10]){
    box(B,x,.56,10.41,.11,.62,.78,.08,.018)
    box(E,x,.86,10.41,.16,.14,.74,-.26,.045)
  }
  const chairPillow=new RoundedBoxGeometry(.44,.34,.14,3,.055).rotateX(.24)
  g.add(chairPillow,L,3.47,.94,10.50,-.76)
  for(const sx of [3.08,3.86])for(const sz of [9.48,9.86])disk(B,sx,.08,sz,.026,.16,.032,-.08,14)
  box(B,3.47,.19,9.67,.90,.09,.52,-.14,.025)
  box(Q,3.47,.31,9.67,.84,.17,.46,-.20,.035)

  // Full-height east-wall oak bookcase (z: 5.79..9.49, facing -X).
  box(B,4.24,1.37,7.64,.44,2.72,3.70,.08,.016)
  box(E,4.02,1.37,7.64,.04,2.58,3.56,.20,.008)
  box(B,4.10,.08,7.64,.48,.16,3.68,.12,.010)
  for(let j=0;j<6;j++){
    const y=.28+j*.44
    box(B,4.09,y,7.64,.40,.048,3.50,.18,.006)
    for(let i=0;i<10;i++){
      const z=5.98+i*.35+(j%2?.025:0)
      const h=.21+.05*((i*7+j*3)%5)/4
      const col=[W,Q,E,A,L,K][(i+j)%6]!
      box(col,4.02,y+.026+h*.5,z,.20,h,.095,(i+j)%4===0?-.76:(i%3)*.11,.005)
      if(i%3===0)box(A,3.915,y+.026+h*.5,z,.008,h*.72,.082,.18,.002)
    }
  }

  // Pleated linen floor lamp grounded at (-2.05, 0, 10.27).
  disk(B,-2.05,.035,10.27,.24,.07,.21,.10,32)
  disk(A,-2.05,.075,10.27,.11,.03,.09,.16,24)
  stem(A,[-2.05,.08,10.27],[-2.05,1.40,10.27],.024,.020,.06)
  stem(A,[-2.05,1.39,10.27],[-1.94,1.56,10.27],.022,.018,.06)
  for(let j=0;j<24;j++){
    const a=j*PI/12
    stem(j%2?W:H,[-1.94+cos(a)*.29,1.54,10.27+sin(a)*.29],[-1.94+cos(a)*.21,1.88,10.27+sin(a)*.21],.024,.018,j%2?.15:2)
  }
  g.add(new T.TorusGeometry(.29,.009,8,40).rotateX(PI/2),A,-1.94,1.54,10.27,.16)
  g.add(new T.TorusGeometry(.21,.009,8,40).rotateX(PI/2),A,-1.94,1.88,10.27,.16)
  disk(H,-1.94,1.72,10.27,.075,.075,.075,2,20)

  // Botanical indoor ficus & fiddle-leaf trees (crisp leafy petal fronds instead of smooth spheres!).
  const indoorTree=(px:number,pz:number,scale:number)=>{
    disk(W,px,.22*scale,pz,.24*scale,.44*scale,.32*scale,.12,28)
    disk(Q,px,.42*scale,pz,.33*scale,.05*scale,.33*scale,-.12,28)
    disk(B,px,.44*scale,pz,.27*scale,.03*scale,.27*scale,-.26,24)
    stem(B,[px,.44*scale,pz],[px+.03,1.22*scale,pz-.02],.042*scale,.026*scale,.04)
    for(let i=0;i<32;i++){
      const a=i*2.399, tier=i%4, reach=(.16+.12*tier)*scale
      const lx=px+cos(a)*reach, lz=pz+sin(a)*reach, ly=(1.08+tier*.19+(i%3)*.06)*scale
      if(i%2===0)stem(B,[px+.02,(1.02+(i%3)*.08)*scale,pz],[lx,ly,lz],.014*scale,.008*scale,.04)
      petal(g,[lx,ly,lz],i%3?G:Q,a,.18+.22*(i%3),(.34+.10*(i%2))*scale,.13*scale,(i%4)*.07-.05)
      petal(g,[lx,ly+.05*scale,lz],i%4?G:Q,a+.35,.42,.24*scale,.095*scale,.06)
    }
  }
  indoorTree(-4.04,10.45,1.05)
  indoorTree(4.10,4.58,.86)

  // Corner Giant 3D Printer Station (North-West living room wall, x: -3.52..-1.62, z: 4.16..5.02).
  const px=-2.62, pz=4.58
  for(const fx of [-3.40,-1.74])for(const fz of [4.26,4.90])box(K,fx,.06,fz,.07,.12,.07,-.22)
  box(B,-2.57,.45,4.58,1.82,.72,.76,-.10,.018)
  box(B,-2.57,.83,4.58,1.88,.055,.82,.26,.012)
  for(let j=0;j<3;j++){
    const dx=-3.12+j*.55
    box(B,dx,.64,4.96,.49,.24,.035,.18,.008)
    box(A,dx,.68,4.985,.18,.020,.022,.16,.004)
  }
  box(K,-2.57,.28,4.95,1.68,.32,.025,-.30)
  for(let i=0;i<3;i++){
    g.add(new T.CylinderGeometry(.11,.11,.08,24).rotateX(PI/2),[Q,L,W][i]!,-3.08+i*.34,.25,4.78,.08)
    g.add(new T.CylinderGeometry(.045,.045,.09,18).rotateX(PI/2),K,-3.08+i*.34,.25,4.78,-.28)
  }
  // Tall Giant Studio 3D Printer Frame (y: 0.857 .. 2.38).
  box(K,px,.95,pz,1.06,.19,.68,-.22,.020)
  box(Q,px,.95,pz+.342,.74,.09,.014,-.08,.006)
  box(C,px+.26,.96,pz+.350,.22,.065,.010,.92)
  box(A,px-.32,.96,pz+.348,.05,.05,.018,.18,.006)
  box(K,px,1.07,pz,.84,.045,.52,-.14,.008)
  box(C,px,1.098,pz,.74,.012,.44,.86)
  for(const cx of [px-.49,px+.49])for(const cz of [pz-.30,pz+.30]){
    box(K,cx,1.68,cz,.068,1.32,.068,-.18,.008)
    box(A,cx,1.68,cz+(cz>pz?.035:-.035),.012,1.26,.008,.18)
  }
  box(K,px,2.34,pz,1.08,.11,.70,-.20,.018)
  box(C,px,2.275,pz,.78,.018,.04,.82)
  for(const sx of [px-.38,px+.38])stem(A,[sx,1.06,pz-.16],[sx,2.28,pz-.16],.014,.014,.20)
  box(K,px,1.76,pz-.06,.94,.065,.09,-.12,.010)
  box(Q,px-.08,1.74,pz+.02,.20,.22,.18,-.06,.018)
  disk(A,px-.08,1.60,pz+.02,.042,.07,.014,.18,16)
  disk(C,px-.08,1.56,pz+.02,.018,.025,.018,.95,14)
  // Twin side-mounted filament spools with bold teal & terracotta winding visible from both angles.
  stem(A,[px+.53,1.78,pz],[px+.79,1.78,pz],.020,.020,.16)
  for(const [ox,col,tone] of [[.60,Q,-.06],[.71,L,-.74]] as const){
    g.add(new T.CylinderGeometry(.175,.175,.014,28).rotateZ(PI/2),K,px+ox-.036,1.78,pz,-.24)
    g.add(new T.CylinderGeometry(.175,.175,.014,28).rotateZ(PI/2),K,px+ox+.036,1.78,pz,-.24)
    g.add(new T.CylinderGeometry(.152,.152,.058,28).rotateZ(PI/2),col,px+ox,1.78,pz,tone)
  }
  disk(Q,-1.84,1.01,4.68,.062,.28,.058,-.12,20)
  disk(K,-1.84,1.17,4.68,.032,.055,.032,-.26,16)
  box(W,-1.88,.87,4.42,.24,.025,.28,.34,.005)
}
