import {surfaceMap} from './surface-map.ts'
import {common,illumination,skyLight} from './roomSun.ts'
import {halos} from './roomGlow.ts'
import * as T from 'three'

export interface RoomPalettes {
  readonly slotOrder: readonly string[]
  readonly themes: readonly {
    readonly sky: readonly string[]
    readonly key: string
    readonly fill: string
    readonly moon: number
    readonly colors: Readonly<Record<string, { readonly lit: string; readonly dark: string }>>
  }[]
}

export interface RoomDrawExtras {
  readonly actorRoot?: T.Object3D | null
  readonly shadowSkip?: readonly (T.Object3D | null | undefined)[]
}

export interface RoomLightingOptions {
  readonly shiftTaskLampZ?: number
}

// Every element has its own shadow and light pigments, in display RGB.
export const STONE=0, LIP=1, BRASS=2, TEAL=3, LEAF=4, BARK=5, GRASS=6, FAR=7,
  ROCK=8, CRYSTAL=9, GUIDE=10, INSET=11, EDGE=12, MIST=13, SHINE=14, DEEP=15
export const ACTOR_SHADOW_LAYER=2
declare const palettes:RoomPalettes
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
const vertex=`
  uniform mat4 sunMatrix;
  attribute vec2 finish;
  varying vec3 p,n,vSunPos,vSunBasis;
  varying vec2 surface;
  void main(){
    surface=finish;
    p=(modelMatrix*vec4(position,1.)).xyz;
    n=normalize(vec3(vec4(normalMatrix*normal,0.)*viewMatrix));
    #ifndef ZONE_EXTERIOR
    vSunPos=(sunMatrix*vec4(p,1.)).xyz*.5+.5;
    vSunBasis=mat3(sunMatrix)*n;
    #else
    vSunPos=vec3(0.);
    vSunBasis=vec3(0.);
    #endif
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`
const shades=weather+`
  varying vec3 p,n,vSunPos,vSunBasis;
  varying vec2 surface;
  uniform vec3 lights[16],darks[16],actor;
  uniform bool character,originalModel;
  uniform sampler2D swatch;
  uniform float taskLampZ;
  const vec3 beam=vec3(-.786,.83,.44);
  void main(){
    vec3 N=normalize(n);
    vec3 sBasis=vSunBasis;
    if(dot(cameraPosition-p,N)<0.){N=-N;sBasis=-sBasis;}
    int i=int(surface.x+.5);
    float val=surface.y;
    vec3 L=keyLight;
    float dotP=dot(N,L);
    float len=length(p-cameraPosition);
    float ao=1.;
    float exposed=1.;
    #ifndef ZONE_EXTERIOR
    if(i!=7&&i!=8&&i!=13&&i!=15&&i!=9&&i!=14&&dotP>-.19)exposed=visibilityPre(vSunPos,sBasis,p,N,1.026);
    #endif
    float day=smoothstep(-.06,.08,dotP)*exposed;
    vec3 c=vec3(0.);
    if(enhanced<.5){
      float tint=.115+.122*N.y+.11*dotP+day*(.47+.3*dotP);
      if(i==4){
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
      c=mix(darks[i],lights[i],clamp(tint+val,0.,1.));
      if(i==2)c+=vec3(.22,.16,.074)*pow(max(0.,dot(reflect(-L,N),normalize(cameraPosition-p))),10.);
      if(i==3||i==9)c+=vec3(.04,.08,.08)*moon;
      if(i==0||i==1||i==12)c*=1.-.052*(1.-smoothstep(-.54,.39,p.y))*(1.-max(0.,N.y));
      if(i==4)c+=vec3(.018,.042,.066)*smoothstep(3.99,5.04,p.y);
      if(i==9)c+=.115*pow(abs(dot(N,normalize(cameraPosition-p))),2.);
      if(i==5)c=mix(c,darks[i],.38);
      if(i==10&&val>.9)c=mix(vec3(.54,.71,.76),vec3(.97,.982,.96),smoothstep(.06,.16,dotP)*.7+.3*max(0.,N.y));
      if(i==4)c=mix(c,lights[i],.045);
    }else{
      #ifndef ZONE_EXTERIOR
      if(character && i!=10 && abs(p.y-actor.y)<.05)ao*=1.-.35*exp(-sq(length(p.xz-actor.xz))*10.);
      #endif
    }
    ${illumination}
    float farFog=smoothstep(17.,94.,len);
    if(i==7||i==13||i==8||i==15){
      farFog=.064+.923*smoothstep(10.,70.,len);
      farFog+=.21*(1.-smoothstep(-2.,6.7,p.y));
      farFog+=.14;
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

export function lighting(renderer:T.WebGLRenderer, scene:T.Scene, paletteSource?:RoomPalettes, options?:RoomLightingOptions){
  const activePalettes=paletteSource??palettes
  const shiftTaskLampZ=options?.shiftTaskLampZ??0
  const sun=new T.OrthographicCamera(-9.4,9.4,9.4,-9.4,.1,40)
  const target=new T.WebGLRenderTarget(2048,2048,{depthTexture:new T.DepthTexture(2048,2048)})
  const depthTexture=target.depthTexture!
  depthTexture.compareFunction=T.LessEqualCompare
  depthTexture.minFilter=depthTexture.magFilter=T.LinearFilter

  // Dedicated 512x512 local shadow pass for dynamic roaming character (0 static room triangles!).
  const actorSun=new T.OrthographicCamera(-1.85,1.85,1.85,-1.85,.2,15)
  actorSun.layers.set(ACTOR_SHADOW_LAYER)
  const actorTarget=new T.WebGLRenderTarget(512,512,{depthTexture:new T.DepthTexture(512,512)})
  const actorDepthTexture=actorTarget.depthTexture!
  actorDepthTexture.compareFunction=T.LessEqualCompare
  actorDepthTexture.minFilter=actorDepthTexture.magFilter=T.LinearFilter

  // Pre-allocate both WebGL2 depth textures (with COMPARE_REF_TO_TEXTURE) at init so
  // sampler2DShadow uniforms are always valid before the first actor shadow render!
  const prevTarget=renderer.getRenderTarget()
  renderer.setRenderTarget(target)
  renderer.clear(false,true,false)
  renderer.setRenderTarget(actorTarget)
  renderer.clear(false,true,false)
  renderer.setRenderTarget(prevTarget)

  const depth=new T.MeshBasicMaterial({colorWrite:false,side:T.DoubleSide})
  const swatchTex=surfaceMap()
  const uniforms={
    swatch:{value:swatchTex},enhanced:{value:1},
    keyLight:{value:new T.Vector3()},keyColor:{value:rgb(0xfff3d5)},fillColor:{value:rgb(0xa4cde4)},
    darks:{value:[] as T.Vector3[]},lights:{value:[] as T.Vector3[]},
    sky:{value:[] as T.Vector3[]},clock:{value:0},moon:{value:0},
    actor:{value:new T.Vector3()},character:{value:true},originalModel:{value:false},
    depthAtlas:{value:target.depthTexture},sunMatrix:{value:new T.Matrix4()},
    actorDepthAtlas:{value:actorTarget.depthTexture},actorSunMatrix:{value:new T.Matrix4()},
    hasActorShadow:{value:0},
    taskLampZ:{value:7.90+shiftTaskLampZ}
  }
  let invalid=true
  let actorInvalid=true
  let shadowPassCount=0
  let actorShadowPassCount=0
  let lastDynamicShadowClock=-10
  function set(index:number){
    const theme=activePalettes.themes[index]!
    const parse=(v:string)=>code(v.slice(1))
    uniforms.sky.value=theme.sky.map(parse)
    uniforms.darks.value=activePalettes.slotOrder.map(k=>parse(theme.colors[k]!.dark))
    uniforms.lights.value=activePalettes.slotOrder.map(k=>parse(theme.colors[k]!.lit))
    uniforms.moon.value=theme.moon
    uniforms.keyColor.value.copy(parse(theme.key))
    uniforms.fillColor.value.copy(parse(theme.fill))
  }
  set(0)

  const makePaintVariant=(extraDefines:Record<string,number>, side:T.Side):T.ShaderMaterial=>
    new T.ShaderMaterial({
      uniforms,
      vertexShader:vertex,
      fragmentShader:shades,
      side,
      defines:{ACTOR_SHADOW:1,SHADOW_TAPS:9,FINISH_QUALITY:2,...extraDefines},
    })

  // `paint` preserves full shader compatibility; specialized variants slash VGPR pressure & enable backface culling!
  const paint=makePaintVariant({},T.DoubleSide)
  const paintFront=makePaintVariant({},T.FrontSide)
  const paintLiving=makePaintVariant({ZONE_LIVING:1},T.FrontSide)
  const paintBedroom=makePaintVariant({ZONE_BEDROOM:1},T.DoubleSide)
  const paintFoliage=makePaintVariant({ZONE_FOLIAGE:1},T.DoubleSide)
  const paintExterior=makePaintVariant({ZONE_EXTERIOR:1},T.FrontSide)
  const paintVariants=[paint,paintFront,paintLiving,paintBedroom,paintFoliage,paintExterior]

  // Submit opaque room depth before shading. Match the paint shader's vertex
  // transform and culling exactly. Reuse geometry and never include alpha decals.
  const occluders:T.Mesh[]=[]
  const depthSurfaces=new Map<T.Side,T.ShaderMaterial>()
  let useDepth:((camera:T.PerspectiveCamera)=>boolean)|undefined
  function primeDepth(enabled:(camera:T.PerspectiveCamera)=>boolean,...meshes:T.Mesh[]){
    useDepth=enabled
    for(const mesh of meshes){
      const surface=mesh.material
      if(Array.isArray(surface)||!paintVariants.includes(surface as T.ShaderMaterial))continue
      let mat=depthSurfaces.get(surface.side)
      if(!mat){
        mat=new T.ShaderMaterial({
          colorWrite:false,side:surface.side,vertexShader:vertex,uniforms,
          fragmentShader:'void main(){gl_FragColor=vec4(0.);}',
        })
        depthSurfaces.set(surface.side,mat)
      }
      const proxy=new T.Mesh(mesh.geometry,mat)
      proxy.renderOrder=-100
      proxy.visible=false
      mesh.add(proxy)
      occluders.push(proxy)
    }
  }

  function setQuality(q:0|1|2){
    const taps=q===0?1:q===1?4:9
    const finishQ=q
    const maxAniso=renderer.capabilities.getMaxAnisotropy()
    swatchTex.anisotropy=Math.min(maxAniso,q===0?1:q===1?2:4)
    swatchTex.needsUpdate=true
    for(const m of paintVariants){
      if(m.defines.SHADOW_TAPS!==taps||m.defines.FINISH_QUALITY!==finishQ){
        m.defines.SHADOW_TAPS=taps
        m.defines.FINISH_QUALITY=finishQ
        m.needsUpdate=true
      }
    }
  }

  const skyMesh=new T.Mesh(new T.SphereGeometry(175,48,32),new T.ShaderMaterial({
    uniforms,vertexShader:screen,fragmentShader:skies,side:T.BackSide,depthWrite:false
  }))
  skyMesh.renderOrder=99
  const radiance=halos(uniforms.clock,uniforms.moon,shiftTaskLampZ)
  scene.add(skyMesh,radiance)
  const lastActor=new T.Vector3()
  const sunCenter=new T.Vector3(.35,1.2,4.15)
  const actorFocus=new T.Vector3()
  const savedVis:boolean[]=[]
  let oldSun=-100,prevShown=false,prevOriginal=false
  renderer.info.autoReset=false
  function draw(
    cam:T.PerspectiveCamera,
    clock:number,
    pos:T.Vector3,
    shown:boolean,
    lit:boolean,
    angle:number,
    islands:T.Object3D,
    gem:T.Object3D,
    walking:boolean,
    output:T.WebGLRenderTarget|null,
    dynamicShadow=true,
    extras?:RoomDrawExtras,
  ){
    renderer.info.reset()
    const isOriginal=scene.background!==null
    uniforms.originalModel.value=isOriginal
    uniforms.clock.value=clock;uniforms.actor.value.copy(pos);uniforms.character.value=shown
    uniforms.enhanced.value=+lit
    const L=uniforms.keyLight.value
    if(lit){
      const a=angle*Math.PI/180
      L.set(-.574*Math.cos(a),Math.sin(a),-.819*Math.cos(a)).normalize()
    }else L.set(-.786,.83,.44).normalize()
    const sunChanged=oldSun!==(lit?angle:-1)
    if(sunChanged){
      sun.position.copy(L).multiplyScalar(18).add(sunCenter)
      sun.lookAt(sunCenter);sun.updateMatrixWorld()
      uniforms.sunMatrix.value.multiplyMatrices(sun.projectionMatrix,sun.matrixWorldInverse)
      oldSun=lit?angle:-1
      actorInvalid=true
    }
    const actorRoot=extras?.actorRoot??null
    const useSplitActorShadow=actorRoot!==null
    const originalChanged=isOriginal!==prevOriginal

    // 1. Static room shadow map (2048^2): baked once unless sun angle or static scene visibility changed!
    const staticChanged=sunChanged||originalChanged||invalid||(!useSplitActorShadow&&shown!==prevShown)
    const legacyActorMoved=!useSplitActorShadow&&shown&&dynamicShadow&&(walking||!lastActor.equals(pos))&&(clock-lastDynamicShadowClock>=1/12)
    if(staticChanged||legacyActorMoved){
      scene.overrideMaterial=depth
      skyMesh.visible=radiance.visible=islands.visible=gem.visible=false
      const skipList=extras?.shadowSkip
      savedVis.length=0
      if(skipList){
        for(let k=0;k<skipList.length;k++){
          const obj=skipList[k]
          savedVis[k]=obj?obj.visible:false
          if(obj)obj.visible=false
        }
      }
      const prevActorVis=actorRoot?actorRoot.visible:false
      if(actorRoot)actorRoot.visible=false
      renderer.setRenderTarget(target)
      renderer.render(scene,sun)
      scene.overrideMaterial=null
      if(actorRoot)actorRoot.visible=prevActorVis
      if(skipList){
        for(let k=0;k<skipList.length;k++){
          const obj=skipList[k]
          if(obj)obj.visible=savedVis[k]!
        }
      }
      skyMesh.visible=islands.visible=gem.visible=!isOriginal
      prevShown=shown;prevOriginal=isOriginal;shadowPassCount++
      if(!useSplitActorShadow){
        lastActor.copy(pos)
        if(legacyActorMoved)lastDynamicShadowClock=clock
      }
    }

    // 2. Dynamic local actor shadow (512^2, layer 2 ONLY -> 0 static room triangles!).
    if(useSplitActorShadow&&shown&&dynamicShadow&&actorRoot.visible){
      uniforms.hasActorShadow.value=1
      const moved=actorInvalid||walking||!lastActor.equals(pos)
      if(moved){
        actorFocus.set(pos.x,pos.y+.9,pos.z)
        actorSun.position.copy(L).multiplyScalar(7).add(actorFocus)
        actorSun.lookAt(actorFocus)
        actorSun.updateMatrixWorld()
        uniforms.actorSunMatrix.value.multiplyMatrices(actorSun.projectionMatrix,actorSun.matrixWorldInverse)
        scene.overrideMaterial=depth
        renderer.setRenderTarget(actorTarget)
        renderer.render(scene,actorSun)
        scene.overrideMaterial=null
        lastActor.copy(pos)
        actorInvalid=false
        actorShadowPassCount++
      }
    }else{
      uniforms.hasActorShadow.value=0
    }

    invalid=false;radiance.visible=lit&&!isOriginal
    renderer.setRenderTarget(output)
    if(useDepth?.(cam)){
      for(const obj of occluders)obj.visible=true
      try{renderer.render(scene,cam)}
      finally{for(const obj of occluders)obj.visible=false}
    }else renderer.render(scene,cam)
  }
  return {
    paint,
    paintFront,
    paintLiving,
    paintBedroom,
    paintFoliage,
    paintExterior,
    set,
    setQuality,
    primeDepth,
    draw,
    invalidateShadow(){invalid=true;actorInvalid=true},
    invalidateActorShadow(){actorInvalid=true},
    get shadowPasses(){return shadowPassCount},
    get actorShadowPasses(){return actorShadowPassCount},
    dispose(){
      for(const proxy of occluders)proxy.removeFromParent()
      for(const mat of depthSurfaces.values())mat.dispose()
      depth.dispose()
      for(const m of paintVariants)m.dispose()
      target.depthTexture?.dispose()
      target.dispose()
      actorTarget.depthTexture?.dispose()
      actorTarget.dispose()
      radiance.material.dispose()
      radiance.geometry.dispose()
      skyMesh.material.dispose()
      skyMesh.geometry.dispose()
    },
  }
}
