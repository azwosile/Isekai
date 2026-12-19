import * as T from 'three'

// Blend presets that keep standard RGB compositing while leaving rt.a (contact-AO mask) untouched.
export const PRESERVE_AO_NORMAL_BLEND = {
  blending: T.CustomBlending,
  blendEquation: T.AddEquation,
  blendSrc: T.SrcAlphaFactor,
  blendDst: T.OneMinusSrcAlphaFactor,
  blendEquationAlpha: T.AddEquation,
  blendSrcAlpha: T.ZeroFactor,
  blendDstAlpha: T.OneFactor,
} as const

export const PRESERVE_AO_ADDITIVE_BLEND = {
  blending: T.CustomBlending,
  blendEquation: T.AddEquation,
  blendSrc: T.SrcAlphaFactor,
  blendDst: T.OneFactor,
  blendEquationAlpha: T.AddEquation,
  blendSrcAlpha: T.ZeroFactor,
  blendDstAlpha: T.OneFactor,
} as const

// One repeatable, mipmapped swatch. R oak, G woven linen, B trowelled plaster,
// A paper fibres / brushed metal. Colour remains in the White Tide palette.
let swatch:T.DataTexture|undefined
export function surfaceMap(){
 if(swatch)return swatch
 const n=512, t=new Uint8Array(n*n*4)
 let seed=75849
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
 const random=Float32Array.from({length:n*n},()=>rand()-.5)
 const {sin,cos,floor,min,max,exp,PI}=Math
 function noise(u:number,v:number,m:number,k:number){
   const x=u*m,y=v*k,i=floor(x),j=floor(y)
   const u0=i&(m-1),u1=(i+1)&(m-1),v0=(j&(k-1))*n,v1=((j+1)&(k-1))*n
   const q=x-i,r=y-j,a=q*q*(3-2*q),b=r*r*(3-2*r)
   return ((1-a)*random[v0+u0]!+a*random[v0+u1]!)*(1-b)+((1-a)*random[v1+u0]!+a*random[v1+u1]!)*b
 }
 const byte=(x:number)=>min(255,max(0,Math.round(128+255*x)))
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
   const at=(j*n+i)*4,u=i/n,v=j/n
   const plain=noise(u,v,4,8),fibre=noise(u,v,8,128),dust=random[j*n+i]!
   // Slow waviness bends all growth lines together around the occasional knot.
   const x=u-.423,y=v-.524,r2=14*x*x+74*y*y
   const knot=exp(-r2*3.5),stripe=v+.035*plain+.009*noise(u,v,8,16)+.098*y*knot
   const ring=2*PI*(stripe*23+noise(u,stripe,2,8)*1.53)
   const latewood=Math.max(0,cos(ring)-.33)
   const crown=sin(ring*2+.71)+.63*sin(ring*5+.23)
   const pore=noise(u,stripe,32,256),swirl=cos(PI*30*Math.sqrt(r2+.0009))
   t[at]=byte(.237*plain+.115*noise(u,stripe,8,32)+.181*fibre+.16*pore+.043*dust
      +.03*crown-.305*(latewood-.165)+knot*(.12*swirl-.09))
   // Alternating over-under yarns with a softened twill rib and occasional slubs.
   const fu=2*PI*(u*64+.164*noise(u,v,32,16)),fv=2*PI*(v*64+.164*noise(u,v,16,32))
   const yarn=noise(u,v,128,4)*.153+noise(u,v,8,64)*.175
   t[at+1]=byte(.123*(cos(fu)+cos(fv))+.191*sin(.5*fu)*sin(.5*fv)+.086*cos(fu*.25-fv*.25)+yarn+.224*dust+.092*plain)
   t[at+2]=byte(.204*plain+.19*noise(u,v,16,16)+.181*noise(u,v,64,64)+.36*dust+.206*noise(u,v,128,128))
   t[at+3]=byte(.27*fibre+.32*noise(u,v,32,256)+.39*dust+.168*noise(u,v,8,32))
 }
 swatch=new T.DataTexture(t,n,n,T.RGBAFormat)
 swatch.wrapS=swatch.wrapT=T.RepeatWrapping
 swatch.generateMipmaps=true
 swatch.magFilter=T.LinearFilter
 swatch.minFilter=T.LinearMipmapLinearFilter
 swatch.anisotropy=2
 swatch.needsUpdate=true
 return swatch
}

// Printable art is subtly warmer and more diffuse than the computer display.
export const printVertex=`
 varying vec2 st;
 varying vec3 wp;
 void main(){
   st=uv;
   wp=(modelMatrix*vec4(position,1.)).xyz;
   gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
 }
`
export const printFragment=`
 uniform sampler2D photo,swatch;
 uniform float light;
 uniform bool monitor;
 varying vec2 st;
 varying vec3 wp;
 void main(){
   vec3 ink=texture2D(photo,st).rgb;
   vec3 eye=normalize(cameraPosition-wp);
   float angle=abs(dot(eye,normalize(cross(dFdx(wp),dFdy(wp)))));
   if(monitor){
     float glare=pow(1.-angle,2.)*.087;
     ink=ink*.944+vec3(.051,.087,.108)*(.24+.32*st.y)+glare*vec3(.76,.952,1.);
   }else{
     vec4 tex=texture2D(swatch,st*vec2(1.8,1.));
     float tooth=.22*(tex.b-.5)+.12*(tex.a-.5);
     ink=mix(ink,vec3(.958,.884,.754),.128)*(1.+tooth);
     ink+=vec3(.044,.064,.072)*pow(1.-angle,3.);
   }
   gl_FragColor=vec4(ink*light,1.);
 }
`

// Very light glazing with double reflections on the bevel and rain traces
// fixed on the outer surface. Keep it in decor so it cannot cast opaque shadows.
export function glazing(group:T.Group,mat:T.Material,x:number,y:number,z:number,w:number,h:number,yaw=0){
 if(!(mat instanceof T.ShaderMaterial))return
 const pane=new T.Mesh(new T.PlaneGeometry(w,h),new T.ShaderMaterial({
   transparent:true,side:T.DoubleSide,depthWrite:false,forceSinglePass:true,
   ...PRESERVE_AO_NORMAL_BLEND,
   uniforms:{swatch:{value:surfaceMap()},moon:mat.uniforms.moon!,size:{value:new T.Vector2(w,h)}},
   vertexShader:printVertex,
   fragmentShader:`
     varying vec2 st;varying vec3 wp;
     uniform sampler2D swatch;uniform float moon;uniform vec2 size;
     void main(){
       vec2 q=st*size;
       vec3 e=normalize(cameraPosition-wp);
       float a=abs(dot(e,normalize(cross(dFdx(wp),dFdy(wp)))));
       float streak=dot(q,vec2(1.,-.43))+.063*(e.x+e.z);
       float shine=(1.-smoothstep(.0,.18,abs(fract(streak*.43)-.42)));
       vec2 d=min(st,1.-st)*size;
       float edge=1.-smoothstep(.005,.065,min(d.x,d.y));
       vec4 grain=texture2D(swatch,q*vec2(1.3,.32));
       float rain=smoothstep(.69,.82,texture2D(swatch,q.yx*vec2(.043,.67)).a);
       vec2 tile=q*vec2(18.,5.);
       vec2 center=texture2D(swatch,(floor(tile)+.5)/32.).ba;
       vec2 p=(fract(tile)-(.14+center*.72))*vec2(1.,3.6);
       float bead=length(p);
       float drop=(1.-smoothstep(.023,.074,bead))*smoothstep(.58,.68,center.x);
       float alpha=.026+.085*shine+.054*edge+.22*pow(1.-a,3.)+.025*(grain.b-.5)+.072*rain+.34*drop;
       vec3 tint=mix(vec3(.834,.96,1.),vec3(.397,.618,.86),moon);
       gl_FragColor=vec4(tint,alpha);
     }`
 }))
 pane.position.set(x,y,z);pane.rotation.y=yaw
 group.add(pane)
}
