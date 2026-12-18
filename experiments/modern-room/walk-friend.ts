import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {common} from './roomSun.ts'

// A tiny travelling photographer. Each rigid piece pivots around its own joint.
export function friend(uniforms:T.ShaderMaterial['uniforms']){
 const paint=new T.ShaderMaterial({
  uniforms,side:T.DoubleSide,
  vertexShader:`
    attribute vec3 ink;
    varying vec3 c,p,n;
    void main(){
      c=ink;
      p=(modelMatrix*vec4(position,1.)).xyz;
      n=normalize(vec3(vec4(normalMatrix*normal,0.)*viewMatrix));
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
  fragmentShader:common+`
   uniform float moon;
   varying vec3 c,p,n;
   void main(){
     vec3 N=normalize(n),V=normalize(cameraPosition-p);
     float up=.5+.5*N.y, rim=pow(1.-max(0.,dot(N,V)),3.);
     float sun=dot(N,keyLight);
     float bright=smoothstep(-.07,.16,sun)*visibility(p,N,.96);
     float night=moon*enhanced;
     float ambient=.66+.29*up+.078*smoothstep(.34,.53,up);
     vec3 col=c*ambient*mix(vec3(.96,1.,1.08),vec3(.74,.76,1.036),night);
     col=mix(col,c*keyColor*1.145+vec3(.086,.074,.046),bright*(.91-.33*night));
     col+=vec3(.024,.043,.067)*(1.-up);
     col+=rim*(.13+.21*max(0.,sun))*mix(vec3(1.,.86,.62),vec3(.59,.77,1.),night);
     vec3 d=vec3(.4,1.55,-1.55)-p;
     col+=vec3(.97,.46,.18)*fall(d*1.05)*(.16+.51*night)*max(.1,dot(N,normalize(d)));
     gl_FragColor=vec4(col,1.);
   }`
 })
 const PI=Math.PI,{cos,sin}=Math
 const fur=0xf07842,russet=0xc84529,peach=0xffc098,milk=0xffeed3,ink=0x222039,
       hair=0x502b2e,blush=0xf08370,sea=0x0f9696,sky=0x4ed1bb,blue=0x233956,
       cocoa=0x744134,sole=0x463041,honey=0xf5ab42,sun=0xffdf74,white=0xfff8f4
 const root=new T.Group()
 function pivot(o:T.Object3D,x:number,y:number,z:number){
    const b=new T.Group();b.position.set(x,y,z);o.add(b);return b
 }
 const buckets=new Map<T.Object3D,T.BufferGeometry[]>()
 function shape(parent:T.Object3D,c:number,g:T.BufferGeometry,x:number,y:number,z:number,rz=0,rx=0,ry=0){
    const a=g.index?g.toNonIndexed():g
    a.deleteAttribute('uv')
    a.rotateZ(rz).rotateX(rx).rotateY(ry).translate(x,y,z)
    const rgb=[c>>16,(c>>8)&255,c&255].map(q=>q/255)
    const buf=new Float32Array(a.attributes.position!.count*3)
    for(let j=0;j<buf.length;j+=3)buf.set(rgb,j)
    a.setAttribute('ink',new T.BufferAttribute(buf,3))
    if(!buckets.has(parent))buckets.set(parent,[])
    buckets.get(parent)!.push(a)
 }
 const ball=(b:T.Object3D,c:number,x:number,y:number,z:number,w:number,h:number,d:number,rz=0,rx=0,ry=0)=>shape(b,c,new T.SphereGeometry(1,22,14).scale(w,h,d),x,y,z,rz,rx,ry)
 const box=(b:T.Object3D,c:number,x:number,y:number,z:number,w:number,h:number,d:number,r:number,rz=0,rx=0)=>shape(b,c,new RoundedBoxGeometry(w,h,d,2,r),x,y,z,rz,rx)
 const tube=(b:T.Object3D,c:number,x:number,y:number,z:number,top:number,bot:number,h:number,rx=0)=>shape(b,c,new T.CylinderGeometry(top,bot,h,22),x,y,z,0,rx)
 const roll=(b:T.Object3D,c:number,x:number,y:number,z:number,r:number,d:number,rx=0)=>shape(b,c,new T.TorusGeometry(r,d,9,32),x,y,z,0,rx)
 function star(b:T.Object3D,x:number,y:number,z:number,r:number){
   const p=new T.Shape()
   for(let j=0;j<8;j++){
     const a=j*PI/4,k=r*(j%2?.358:1)
     if(j===0)p.moveTo(k,0);else p.lineTo(cos(a)*k,sin(a)*k)
   }
   p.closePath()
   shape(b,sun,new T.ExtrudeGeometry(p,{depth:.004,bevelSize:.001,bevelThickness:.001,bevelSegments:1}),x,y,z)
 }
 const hips=pivot(root,0,.428,0),body=pivot(hips,0,.027,0),head=pivot(body,0,.65,.005)
 // Cream parka, brass snaps and a short scarf.
 ball(hips,blue,0,.008,0,.164,.114,.128)
 ball(body,milk,0,.188,0,.18,.225,.141)
 tube(body,fur,0,.159,0,.144,.191,.269)
 ball(body,fur,0,.273,0,.167,.115,.157)
 tube(body,russet,0,.038,0,.195,.195,.043)
 box(body,cocoa,0,.158,.169,.012,.268,.015,.005,0,-.155)
 for(let j=0;j<3;j++)ball(body,sun,0,.083+.063*j,.189-.011*j,.012,.012,.008)
 for(const s of [-1,1]){
   box(body,russet,s*.107,.107,.143,.068,.019,.031,.007,s*-.45)
   box(body,cocoa,s*.119,.242,.102,.043,.251,.031,.01,-s*.17)
   box(body,honey,s*.118,.216,.123,.045,.034,.009,.004,-s*.17)
 }
 ball(body,sea,0,.36,.014,.211,.089,.19)
 ball(body,sky,0,.395,.014,.206,.062,.183)
 const scarf=pivot(body,-.124,.341,.14)
 box(scarf,sea,0,-.075,.028,.084,.173,.04,.015,0,-.179)
 box(scarf,sky,0,-.134,.04,.087,.024,.044,.009)
 // Leather pack, map roll and a four-point compass emblem on the flap.
 box(body,cocoa,0,.178,-.176,.322,.323,.148,.047)
 box(body,honey,0,.192,-.195,.298,.288,.142,.037)
 box(body,russet,0,.141,-.27,.222,.122,.046,.016)
 box(body,cocoa,0,.254,-.257,.31,.139,.052,.021)
 box(body,honey,0,.268,-.266,.3,.114,.053,.022)
 for(const s of [-1,1]){
   box(body,cocoa,s*.096,.182,-.292,.029,.1,.016,.005)
   ball(body,sun,s*.096,.161,-.302,.009,.009,.005)
 }
 tube(body,blue,0,.259,-.301,.051,.051,.02,PI/2)
 roll(body,sun,0,.259,-.314,.051,.004)
 star(body,0,.259,-.318,.038)
 shape(body,sea,new T.CylinderGeometry(.039,.039,.345,24),0,.362,-.205,PI/2)
 for(const s of [-1,1])shape(body,cocoa,new T.CylinderGeometry(.042,.042,.036,20),s*.104,.362,-.205,PI/2)
 // Round hood with little pointed ears and inlaid peach fur.
 ball(head,fur,0,.022,-.026,.313,.312,.296)
 ball(head,milk,0,-.006,.068,.306,.284,.265)
 ball(head,hair,0,-.015,.091,.285,.262,.256)
 ball(head,peach,0,-.044,.136,.248,.213,.232)
 const eyes=pivot(head,0,-.054,0)
 for(const s of [-1,1]){
   ball(head,fur,s*.195,.24,-.004,.091,.17,.084,-s*.298)
   const ear=(c:number,x:number,y:number,z:number,w:number,h:number,d:number)=>{
     const path=new T.Shape()
     path.moveTo(-w*.5,0);path.lineTo(w*.5,0);path.lineTo(w*.21*s,h);path.closePath()
     shape(head,c,new T.ExtrudeGeometry(path,{depth:d,bevelEnabled:true,bevelThickness:.018,bevelSize:.014,bevelSegments:3}),x,y,z)
   }
   ear(fur,s*.195,.218,.003,.126,.156,.059)
   ear(russet,s*.204,.258,.059,.106,.091,.012)
   ear(peach,s*.207,.27,.074,.076,.064,.008)
   ball(head,hair,s*.229,-.056,.211,.045,.138,.053,-s*.08)
   // Headphones on the hood.
   ball(head,blue,s*.298,-.033,.018,.039,.122,.112)
   ball(head,honey,s*.324,-.033,.02,.032,.099,.089)
   ball(head,sea,s*.346,-.033,.021,.019,.072,.068)
   ball(head,milk,s*.361,-.033,.022,.008,.026,.026)
   ball(eyes,ink,s*.105,0,.346,.032,.058,.019,0,0,s*.29)
   ball(eyes,0xac623b,s*.105,-.021,.356,.019,.025,.011)
   ball(eyes,white,s*.105-.007,.022,.365,.011,.015,.007)
   ball(head,blush,s*.167,-.109,.299,.039,.016,.009,0,.212,s*.65)
   ball(head,hair,s*.111,.037,.332,.051,.009,.013,-s*.115,0,s*.29)
   ball(head,hair,s*.174,.097,.273,.07,.129,.054,s*.33)
 }
 for(let j=-1;j<=1;j++)ball(head,hair,.088*j,.135+.023*j,.295-.017*Math.abs(j),.072,.112,.046,-.44)
 const smile=new T.QuadraticBezierCurve3(new T.Vector3(-.031,-.124,.349),new T.Vector3(0,-.149,.348),new T.Vector3(.031,-.124,.349))
 shape(head,cocoa,new T.TubeGeometry(smile,14,.005,6,false),0,0,0)
 ball(head,honey,.163,.122,.32,.053,.055,.012)
 star(head,.163,.122,.333,.042)
 const limbs:{s:number,arm:T.Group,hand:T.Group,thigh:T.Group,shin:T.Group,boot:T.Group}[]=[]
 for(const s of [-1,1]){
   const arm=pivot(body,.176*s,.302,0),hand=pivot(arm,0,-.149,0)
   ball(arm,fur,0,-.067,0,.07,.122,.078)
   ball(hand,fur,0,-.046,0,.068,.102,.074)
   tube(hand,milk,0,-.12,0,.068,.065,.045)
   ball(hand,peach,0,-.172,.008,.056,.067,.052)
   ball(hand,peach,-s*.033,-.162,.043,.023,.034,.027)
   const thigh=pivot(hips,.09*s,0,0),shin=pivot(thigh,0,-.175,0),boot=pivot(shin,0,-.175,0)
   ball(thigh,blue,0,-.064,0,.083,.116,.096)
   tube(thigh,blue,0,-.079,0,.081,.085,.099)
   tube(thigh,sea,0,-.132,0,.084,.082,.021)
   ball(shin,milk,0,-.043,0,.057,.104,.057)
   tube(shin,sea,0,-.041,0,.06,.059,.023)
   tube(shin,cocoa,0,-.129,0,.069,.073,.095)
   tube(shin,honey,0,-.088,0,.071,.07,.023)
   box(boot,cocoa,0,-.005,.027,.151,.122,.231,.046)
   box(boot,sole,0,-.06,.029,.156,.036,.244,.017)
   box(boot,milk,0,-.013,.104,.149,.062,.082,.026)
   box(boot,honey,0,.036,.054,.117,.026,.068,.012)
   limbs.push({s,arm,hand,thigh,shin,boot})
 }
 for(const [owner,parts] of buckets){
   owner.add(new T.Mesh(mergeGeometries(parts),paint))
   parts.forEach(p=>p.dispose())
 }
 let phase=0,pace=0,sprint=0
 function update(t:number,dt:number,travel:number,running:boolean){
   const damp=T.MathUtils.damp
   sprint=damp(sprint,+running,12,dt)
   const stride=.382+.156*sprint
   pace=damp(pace,Math.min(1,travel/Math.max(.0001,dt*1.02)),19,dt)
   phase+=travel*PI/stride
   const rise=(1-Math.cos(phase*2))*.5
   hips.position.y=.408+pace*(.015*rise-.024-.025*sprint)
   body.position.y=.027+.0045*sin(t*2.54)*(1-pace)
   body.rotation.x=.028+pace*(.074+sprint*.11)
   body.rotation.y=-sin(phase)*.13*pace
   body.rotation.z=.033*pace*sin(phase)
   head.rotation.y=.14*sin(phase)*pace+.147*sin(t*1.34)*(1-pace)
   head.rotation.x=-.11-body.rotation.x+.041*sin(t*2.5)+.024*rise*pace
   head.rotation.z=.042*sin(t*1.32)*(1-pace)
   eyes.scale.y=1-.967*Math.pow(Math.max(0,cos(t*1.791-3.1)),280)
   scarf.rotation.z=-.37+.12*sin(t*2.33)+.24*pace*sin(phase*2)
   for(const {s,arm,hand,thigh,shin,boot} of limbs){
     const a=phase+(s>0?PI:0)
     const lift=Math.max(0,sin(a)),swing=cos(a)
     const z=-swing*stride*.48*pace
     const y=hips.position.y-.078-pace*lift*lift*(.096+.064*sprint)
     const angle=Math.atan2(-z,y)
     const knee=2*Math.acos(Math.min(1,Math.hypot(y,z)/.35))
     thigh.rotation.x=angle-knee/2
     shin.rotation.x=knee
     boot.rotation.x=-angle-knee/2+pace*lift*.21
     arm.rotation.z=s*(.182+.053*cos(t*2.55)+pace*.041)
     arm.rotation.x=-swing*pace*(.51+.32*sprint)-.043
     hand.rotation.x=-.183-pace*(.23+.35*sprint)
   }
 }
 update(0,0,0,false)
 return {root,update}
}
