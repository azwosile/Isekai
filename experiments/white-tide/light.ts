import {common,reflections,illumination,skyLight} from './sun.ts'
import {halos} from './glow.ts'
import * as T from 'three'

// Every element has its own shadow and light pigments, in display RGB.
export const STONE=0, LIP=1, BRASS=2, TEAL=3, LEAF=4, BARK=5, GRASS=6, FAR=7,
  ROCK=8, CRYSTAL=9, GUIDE=10, INSET=11, EDGE=12, MIST=13, SHINE=14, DEEP=15
export const banks = [
  { name:'青瓷', sky:[0x2d98cf,0xc0eef3,0xfffef2,0x1f92b0,0x67e1cc], paint:[
    '8bbfd1 fff6e0','bcdfe2 fffff1','b77843 ffdf83','13768a 30d0c0',
    'ce643d ffda62','6b5050 985c39','338783 a6d772','428eb3 b8dad2',
    '398bb3 7ccacb','087f9d 4ffcea','263b53 627e91','69a8b1 b0d9cf',
    '77b0c1 e2f2e4','8ecedc ddf6eb','ffe798 fffff9','387993 73bfbc']},
  { name:'琥珀', sky:[0xbd6b82,0xffe9b6,0xfff7da,0x588c98,0xf3baa1], paint:[
    'cc9384 ffeabe','efb292 fff7d8','b96438 ffe39b','14556a 47bbc0',
    'b63d30 ff9751','51384c 85443b','6b6c68 e6bb67','b77470 f7bb93',
    '9a6674 e1a580','10799a 69ffed','313553 76576a','b07465 fac493',
    'ab7575 f5cfa3','df9480 ffe3b1','ffe59b fffff3','694d61 ca806d']},
  { name:'月蓝', sky:[0x0b1032,0x6771b4,0xc2cfff,0x182d57,0x35688a], paint:[
    '364577 96bfe2','4a6090 c3e5fa','af6845 ffdd89','215282 52d7d9',
    '54468d bc97f9','202349 535181','254977 68baaf','36396c 757fae',
    '242d61 5d81ad','2bb8d3 87fffe','101b33 455171','345780 678fbb',
    '2e4068 7592bf','454d83 8f94c2','9ffbf1 fffff8','23345c 4c6c98']},
  { name:'蔷薇', sky:[0x7772b9,0xffdfdc,0xfff5e8,0x6b89b3,0xf1c3d2], paint:[
    'b7a1c4 fff0e9','d4bbd3 fffff2','b37168 ffdf96','43679b 77d5ce',
    'd85282 ffa6b6','604567 94607a','547a9b 95d7bb','987dae e0b4cf',
    '7c6c9f b898cb','297dae 8bfced','273052 696b94','a681a9 e2bdd4',
    '897ba5 f6dae0','b496c7 f5d4dc','ffdca2 fffef8','5f658c b794b3']}
]
const rgb=(n:number)=>new T.Vector3((n>>16)/255,(n>>8&255)/255,(n&255)/255)
const code=(v:string)=>rgb(parseInt(v,16))
const weather=common+`
  uniform vec3 sky[5];
  uniform float clock,moon;
  const vec3 solar=vec3(-.511,.183,-.842);
  float sun(vec3 v){return length(v-(enhanced>.5?keyLight:normalize(solar)));}
`
const screen=`
  varying vec3 look;
  void main(){
    look=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    gl_Position.z=gl_Position.w;
  }`
// The cloud shapes live on the sky sphere. No sprites, point sampling or dither.
const skies=weather+`
  varying vec3 look;
  float lobe(vec2 uv, vec2 center, vec2 radius){
    return length((uv-center)/radius)-1.;
  }
  float cloud(vec2 uv){
    float body=lobe(uv,vec2(.01,.02),vec2(.53,.092));
    body=min(body,lobe(uv,vec2(-.19,.09),vec2(.22,.166)));
    body=min(body,lobe(uv,vec2(.06,.06),vec2(.23,.145)));
    body=min(body,lobe(uv,vec2(.24,.045),vec2(.18,.11)));
    body=min(body,lobe(uv,vec2(-.044,.114),vec2(.144,.197)));
    body=min(body,lobe(uv,vec2(-.32,.053),vec2(.134,.124)));
    return max(body,-uv.y*6.-.12);
  }
  void main(){
    vec3 v=normalize(look);
    float h=v.y;
    float dist=sun(v);
    vec3 c=mix(sky[1],sky[0],smoothstep(-.072,.34,h));
    c=mix(c,sky[2],.55*exp(-dist*10.2));
    c+=.056*(1.-smoothstep(.038,.072,dist));
    c+=.057*(1.-smoothstep(.068,.069,dist))*(1.-moon);
    c=mix(c,vec3(1.,1.,.925),1.-smoothstep(.037,.038,dist));
    float a=atan(v.x,-v.z);
    for(int i=0;i<7;i++){
      float j=float(i);
      float origin=j*.907+.286+clock*.0014;
      float dx=atan(sin(a-origin),cos(a-origin));
      float height=.112+.018*cos(14.*j);
      vec2 uv=vec2(dx,(h-height)*1.99)/(.41+.136*cos(j*2.3));
      float shape=cloud(uv);
      float rim=cloud(uv+vec2(-.023,.076));
      c=mix(c,mix(sky[2],sky[1],.52*(1.-smoothstep(-.02,.02,rim))),
        (1.-smoothstep(-.011,.013,shape))*(.81-.59*moon)*smoothstep(.01,.08,h));
      float line=lobe(uv,vec2(.497,-.054),vec2(.27,.01));
      c=mix(c,sky[2],(1.-smoothstep(-.22,.22,line))*.65);
    }
    ${skyLight}
    gl_FragColor=vec4(c,1.);
  }`
const sea=weather+`
  varying vec3 look;
  uniform mat4 mirrorMatrix;
  uniform sampler2D reflectMap;
  void main(){
    float d=length(look);
    vec2 p=(cameraPosition+look).xz;
    vec2 v=p*vec2(.52,3.2);
    float u=ripples(v+vec2(.19*clock,.54*clock));
    float w=ripples(v*.53+vec2(-.07*clock,.21*clock));
    float caustic=u*.59+w*.41;
    float mist=smoothstep(7.,117.,d);
    float light=exp(-abs(normalize(look).x+.511)*8.);
    vec3 c=mix(sky[3],sky[4],.42+.25*mist+.22*w+.08*smoothstep(.54,.59,u));
    float shadow=1.-(1.-smoothstep(0.,1.15,abs(p.x+1.37)-3.0))*(1.-smoothstep(14.,16.,abs(p.y)));
    c=mix(c,sky[3],.28*(1.-shadow));
    if(enhanced<.5){
    float shine=smoothstep(.769-light*.131,.813-light*.131,caustic);
    c=mix(c,sky[2],(1.-smoothstep(12.,50.,d))*shine*.81);
    c=mix(c,sky[2],light*.24*smoothstep(12.,28.,d));
    }
    vec2 ripple=.227*vec2(w,u);
    float terrace=length(p-vec2(-8.5,-4.9)+ripple);
    float pier=length(p-vec2(0.,-9.6)+ripple);
    if(enhanced<.5){
    c=mix(c,sky[3],(1.-smoothstep(3.2,5.18,terrace))*.86);
    c=mix(c,sky[3],(1.-smoothstep(4.69,6.65,pier))*.87);
    c=mix(c,sky[2],(1.-smoothstep(.02,.081,abs(terrace-3.73)))*.68);
    c=mix(c,sky[2],(1.-smoothstep(.03,.11,abs(pier-4.93)))*.72);
    float dPole=abs(p.x-21.25);
    float reflection=(1.-smoothstep(1.59,2.58,dPole+1.6*u))*(1.-smoothstep(1.,17.,abs(p.y+37.)));
    c=mix(c,sky[3],reflection*.49);
    c=mix(c,sky[1],smoothstep(20.,94.,d)*.732);
    }
    ${reflections}
    gl_FragColor=vec4(c,1.);
  }`
const vertex=`
  attribute vec2 finish;
  varying vec3 p,n;
  varying vec2 surface;
  void main(){
    surface=finish;
    p=(modelMatrix*vec4(position,1.)).xyz;
    n=normalize(vec3(vec4(normalMatrix*normal,0.)*viewMatrix));
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`
const shades=weather+`
  varying vec3 p,n;
  varying vec2 surface;
  uniform vec3 lights[16],darks[16],actor;
  uniform bool character;
  const vec3 beam=vec3(-.786,.83,.44);
  void main(){
    vec3 N=normalize(n);
    if(surface.x<3.5&&dot(cameraPosition-p,N)<0.)N=-N;
    int i=int(surface.x+.5);
    float val=surface.y;
    vec3 L=keyLight;
    float dotP=dot(N,L);
    float len=length(p-cameraPosition);
    float tint=.115+.122*N.y+.11*dotP;
    float ao=1.;
    float exposed=1.;
    if(i!=7&&i!=8&&i!=13&&i!=15&&i!=9&&i!=14&&dotP>-.19)exposed=visibility(p,N,1.026);
    float day=smoothstep(-.06,.08,dotP)*exposed;
    tint+=day*(.47+.3*dotP);
    if(enhanced<.5&&i==4){
      float leaf=sin(p.x*6.5+p.z*3.)*sin(p.y*9.5-p.z*1.7);
      tint=.14+.26*dotP+.33*smoothstep(.06,.123,dotP+.116*leaf)+.29*N.y;
      tint+=.26*smoothstep(.56,.61,dotP+.074*leaf);
    }
    if(i==7||i==13) tint=.44+.37*dotP+.12*N.y;
    if(i==9) tint=.46+.39*dotP+.21*N.y;
    if(i==10) tint=.14+.39*smoothstep(.14,.26,dotP)+.26*dotP;
    if(i==14)tint=.63+.21*sin(clock*2.);
    if(i==2)tint=.45+.38*dotP+.12*N.y;
    if(i==3)tint=.32+.27*day+.15*dotP;
    vec3 c=mix(darks[i],lights[i],clamp(tint+val,0.,1.));
    if(i==2)c+=vec3(.22,.16,.074)*pow(max(0.,dot(reflect(-L,N),normalize(cameraPosition-p))),10.);
    if(i==3||i==9)c+=vec3(.04,.08,.08)*moon;
    if(i==0||i==1||i==12){
      c*=1.-.052*(1.-smoothstep(-.54,.39,p.y))*(1.-max(0.,N.y));
    }
    if(i==4)c+=vec3(.018,.042,.066)*smoothstep(3.99,5.04,p.y);
    if(i==9)c+=.115*pow(abs(dot(N,normalize(cameraPosition-p))),2.);
    if(i==5)c=mix(c,darks[i],.38);
    if(i==10&&val>.9)c=mix(vec3(.54,.71,.76),vec3(.97,.982,.96),smoothstep(.06,.16,dotP)*.7+.3*max(0.,N.y));
    if(enhanced<.5 && character && abs(p.y)<.59 && i!=10){
      vec2 f=p.xz-actor.xz;
      float s=clamp(dot(f,vec2(1.18,-.68))/1.855,0.,1.);
      float d=length(f-s*vec2(1.18,-.68));
      float penumbra=.017+.048*s;
      float occlusion=1.-smoothstep(.179-penumbra,.199+penumbra,d);
      ao=min(ao,1.-occlusion*.81*exposed-.36*exp(-dot(f,f)*9.7));
    }
    if(enhanced<.5 && i==0 && abs(p.y)<.01){
      c*=1.-.077*pow(clamp(abs(p.x)/3.2,0.,1.),6.);
      float seam=abs(fract((p.z+1.)*.5)-.5);
      c=mix(c,darks[0],(1.-smoothstep(.002,.012+fwidth(seam)*.5,seam))*.23);
    }
    if(i==4)c=mix(c,lights[i],.045);
    c=mix(darks[i]*.85,c,ao);
    if(enhanced>.5 && character && i!=10 && abs(p.y-actor.y)<.05)ao*=1.-.35*exp(-sq(length(p.xz-actor.xz))*10.);
    ${illumination}
    float farFog=smoothstep(17.,94.,len);
    if(i==7||i==13||i==8||i==15){
      farFog=.064+.923*smoothstep(21.,119.,len);
      farFog+=.21*(1.-smoothstep(-2.,6.7,p.y));
      if(i==7||i==13)farFog+=.46*(1.-smoothstep(1.,14.,abs(p.x)));
    }
    if(i==10)farFog=0.;
    if(enhanced>.5){
      farFog*=.75;
      float fogLight=pow(max(dot(normalize(p-cameraPosition),keyLight),0.),7.);
      vec3 air=mix(sky[1]*vec3(.88,.95,1.),keyColor,fogLight*.81);
      c=mix(c,air,min(1.,farFog));
      c=mix(c,air,smoothstep(14.,58.,len)*.185);
      gl_FragColor=vec4(c,1.);return;
    }
    gl_FragColor=vec4(mix(c,sky[1],min(1.,farFog)),1.);
  }`

export function lighting(renderer:T.WebGLRenderer, scene:T.Scene){
  const sun=new T.OrthographicCamera(-17,17,17,-17,.1,80)
  const mirrorCam=new T.PerspectiveCamera()
  const reflected=new T.WebGLRenderTarget(960,540)
  const target=new T.WebGLRenderTarget(2048,2048,{depthTexture:new T.DepthTexture(2048,2048)})
  const depthTexture=target.depthTexture!
  depthTexture.compareFunction=T.LessEqualCompare
  depthTexture.minFilter=depthTexture.magFilter=T.LinearFilter
  const depth=new T.MeshBasicMaterial({colorWrite:false,side:T.DoubleSide})
  const uniforms={
    enhanced:{value:1},
    reflectMap:{value:reflected.texture},mirrorMatrix:{value:new T.Matrix4()},
    keyLight:{value:new T.Vector3()},keyColor:{value:rgb(0xfff3d5)},fillColor:{value:rgb(0xa4cde4)},
    darks:{value:[] as T.Vector3[]},lights:{value:[] as T.Vector3[]},
    sky:{value:[] as T.Vector3[]},clock:{value:0},moon:{value:0},
    actor:{value:new T.Vector3()},character:{value:true},
    depthAtlas:{value:target.depthTexture},sunMatrix:{value:new T.Matrix4()}
  }
  let invalid=true
  function set(index:number){
    invalid=true
    const theme=banks[index]!
    uniforms.sky.value=theme.sky.map(rgb)
    uniforms.darks.value=theme.paint.map(s=>code(s.slice(0,6)))
    uniforms.lights.value=theme.paint.map(s=>code(s.slice(7)))
    uniforms.moon.value=index===2?1:0
    uniforms.keyColor.value.copy(rgb([0xfff3d7,0xffca92,0xc0d6ff,0xffe2df][index]!))
    uniforms.fillColor.value.copy(rgb([0x99c9ee,0xb492c5,0x879ded,0xbaa3e9][index]!))
  }
  set(0)
  const paint=new T.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader:shades,side:T.DoubleSide})
  const skyMesh=new T.Mesh(new T.SphereGeometry(175,48,32),new T.ShaderMaterial({
    uniforms,vertexShader:screen,fragmentShader:skies,side:T.BackSide,depthWrite:false
  }))
  skyMesh.renderOrder=99
  const water=new T.Mesh(new T.PlaneGeometry(360,360),new T.ShaderMaterial({
    uniforms,vertexShader:screen.replace('gl_Position.z=gl_Position.w;',''),fragmentShader:sea,side:T.DoubleSide
  }))
  water.position.y=-1.78;water.rotation.x=-Math.PI/2
  const radiance=halos(uniforms.clock,uniforms.moon)
  scene.add(skyMesh,water,radiance)
  const mirrorLook=new T.Vector3()
  const mirrorUp=new T.Vector3()
  const size=new T.Vector2()
  const lastActor=new T.Vector3()
  let oldSun=-100,prevShown=false,timeReflected=-1
  const oldVP=new T.Matrix4(),vp=new T.Matrix4()
  const reducedPaint=new T.ShaderMaterial({uniforms,side:T.DoubleSide,vertexShader:vertex,fragmentShader:`
    varying vec3 p,n;
    varying vec2 surface;
    uniform vec3 lights[16],darks[16],sky[5],keyLight,keyColor,fillColor;
    void main(){
      if(p.y < -1.78)discard;
      vec3 N=normalize(n);
      int i=int(surface.x+.5);
      float day=smoothstep(-.13,.25,dot(N,keyLight));
      vec3 color=mix(darks[i]*fillColor,lights[i]*keyColor,.19+.52*day+.13*N.y);
      if(i==14||i==9)color=lights[i];
      float d=length(cameraPosition-p);
      gl_FragColor=vec4(mix(color,sky[1],.63*smoothstep(18.,94.,d)),1.);
    }`})
  const backSky=new T.ShaderMaterial({
    side:T.BackSide,uniforms,vertexShader:screen,depthWrite:false,fragmentShader:`
      varying vec3 look;
      uniform vec3 sky[5];
      void main(){gl_FragColor=vec4(mix(sky[1],sky[0],smoothstep(.01,.41,normalize(look).y)),1.);}
    `})
  const skyMaterial=skyMesh.material
  renderer.info.autoReset=false
  function draw(cam:T.PerspectiveCamera,clock:number,pos:T.Vector3,shown:boolean,lit:boolean,angle:number,islands:T.Mesh,gem:T.Mesh,walking:boolean){
    renderer.info.reset()
    uniforms.clock.value=clock;uniforms.actor.value.copy(pos);uniforms.character.value=shown
    uniforms.enhanced.value=+lit
    const L=uniforms.keyLight.value
    if(lit){
      const a=angle*Math.PI/180
      L.set(-.574*Math.cos(a),Math.sin(a),-.819*Math.cos(a)).normalize()
    }else L.set(-.786,.83,.44).normalize()
    const sunChanged=oldSun!==(lit?angle:-1)
    if(sunChanged){
      sun.position.copy(L).multiplyScalar(40)
      sun.lookAt(0,0,0);sun.updateMatrixWorld()
      uniforms.sunMatrix.value.multiplyMatrices(sun.projectionMatrix,sun.matrixWorldInverse)
      oldSun=lit?angle:-1
    }
    // The emissive crystal is omitted from the caster pass. Idle frames reuse the depth map.
    const changed=sunChanged||shown!==prevShown||invalid
    const updateShadow=changed||(shown&&(walking||!lastActor.equals(pos)))
    if(updateShadow){
      scene.overrideMaterial=depth
      water.visible=skyMesh.visible=radiance.visible=islands.visible=gem.visible=false
      renderer.setRenderTarget(target)
      renderer.render(scene,sun)
      scene.overrideMaterial=null
      skyMesh.visible=islands.visible=gem.visible=true
      lastActor.copy(pos);prevShown=shown
    }
    cam.updateMatrixWorld();vp.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
    renderer.getDrawingBufferSize(size)
    const k=Math.min(.365,800/size.x)
    const changeView=!oldVP.equals(vp)||reflected.width!==Math.round(size.x*k)
    if(lit&&(changed||changeView||clock-timeReflected>.2)){
      water.visible=radiance.visible=false
      oldVP.copy(vp)
      timeReflected=clock
      reflected.setSize(Math.round(size.x*k),Math.round(size.y*k))
      mirrorCam.copy(cam)
      mirrorCam.position.y=water.position.y*2-cam.position.y
      cam.getWorldDirection(mirrorLook);mirrorLook.y*=-1
      mirrorUp.set(0,1,0).applyQuaternion(cam.quaternion)
      mirrorCam.up.set(-mirrorUp.x,mirrorUp.y,-mirrorUp.z)
      mirrorCam.lookAt(mirrorLook.add(mirrorCam.position))
      mirrorCam.updateMatrixWorld()
      uniforms.mirrorMatrix.value.multiplyMatrices(mirrorCam.projectionMatrix,mirrorCam.matrixWorldInverse)
      skyMesh.material=backSky
      scene.traverse(o=>{if(o instanceof T.Mesh&&o.material===paint)o.material=reducedPaint})
      renderer.setRenderTarget(reflected)
      renderer.render(scene,mirrorCam)
      skyMesh.material=skyMaterial
      scene.traverse(o=>{if(o instanceof T.Mesh&&o.material===reducedPaint)o.material=paint})
    }
    invalid=false;radiance.visible=lit;water.visible=true
    renderer.setRenderTarget(null)
    renderer.render(scene,cam)
  }
  return {paint,set,draw,dispose(){depth.dispose();target.dispose();reflected.dispose();reducedPaint.dispose();backSky.dispose()}}
}
