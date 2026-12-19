import * as T from 'three'
import {PRESERVE_AO_ADDITIVE_BLEND} from './surface-map.ts'

// Depth-tested additive light proxies. They never blur the rendered frame.
export function halos(clock:{value:number},moon:{value:number},shiftTaskLampZ=0){
  const geometry=new T.InstancedBufferGeometry()
  const disc=new T.CircleGeometry(1,8)
  geometry.index=disc.index
  geometry.setAttribute('position',disc.getAttribute('position'))
  const centers:number[]=[],kind:number[]=[]
  function emit(x:number,y:number,z:number,r:number,t:number){
    centers.push(x,y,z,r);kind.push(t)
  }
  // Bedroom & entry warm lamps + monitor
  emit(-.55,1.46,-1.55,.72,0)
  emit(.425,1.492,-1.61,.5,0)
  emit(1.78,1.39,-1.525,.8,1)
  emit(4.26,2.26,-.3,.89,0)
  // Living room pendant lamps over giant photo table, adjustable desk lamp, floor lamp, and 3D printers
  emit(-.78,1.98,7.52,.64,0)
  emit(.18,1.98,7.52,.72,0)
  emit(1.14,1.98,7.52,.64,0)
  emit(-1.28,1.27,7.90+shiftTaskLampZ,.46,0)
  emit(-1.94,1.72,10.27,.76,0)
  emit(-1.56,.99,6.94,.34,1)
  emit(-2.62,1.52,4.76,.66,1)
  for(let j=0;j<42;j++)emit(0,0,0,.008+.014*Math.cos(32*j)**2,3+j)
  for(let j=0;j<32;j++)emit(0,0,0,.009+.013*Math.sin(29*j)**2,45+j)
  geometry.instanceCount=kind.length
  geometry.setAttribute('origin',new T.InstancedBufferAttribute(new Float32Array(centers),4))
  geometry.setAttribute('kind',new T.InstancedBufferAttribute(new Float32Array(kind),1))
  const material=new T.ShaderMaterial({depthWrite:false,transparent:true,...PRESERVE_AO_ADDITIVE_BLEND,
    uniforms:{clock,moon},
    vertexShader:`
      attribute vec4 origin;
      attribute float kind;
      varying vec2 uv0;
      varying float tone,twinkle;
      uniform float clock;
      void main(){
        tone=kind;
        uv0=position.xy;
        twinkle=1.;
        vec3 world=origin.xyz;
        
        if(kind>=3.){
          float t=kind*123.96, a=t+clock*.21;
          float radius=1.72*fract(t*.15);
          world=vec3(kind<45.?(cos(a)*radius+.38):(cos(a)*radius*1.35-.15),.74+mod(t*.173+.048*clock,1.96),kind<45.?(-1.63+.67*radius*sin(a)):(7.52+1.25*radius*sin(a)));
          twinkle=pow(.5+.5*sin(clock*2.1+kind),2.)*smoothstep(0.,1.,world.y)*(1.-smoothstep(3.3,4.59,world.y));
        }
        vec4 view=viewMatrix*vec4(world,1.);
        view.z+=kind==0.?.218:kind==1.?.1:kind==2.?1.21:0.;
        view.xy+=position.xy*origin.w;
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`
      varying vec2 uv0;
      varying float tone,twinkle;
      uniform float moon,clock;
      void main(){
        float r=length(uv0);
        vec3 c=vec3(1.,.58,.19);
        float glow=exp(-r*r*6.)*.22+exp(-r*r*34.)*.41+exp(-r*16.)*.67;
        float e=.19+.62*moon;
        if(tone==1.){c=vec3(.15,.98,1.);e=(.063+.093*moon)*(.89+.11*cos(clock*2.14));}
        if(tone==2.){e=.096+.88*moon;c=vec3(1.,.72,.38);}
        if(tone>2.){c=vec3(1.,.89,.57);e=twinkle*.63;glow=exp(-r*4.)+1.-smoothstep(.14,.43,r);}
        gl_FragColor=vec4(c*glow*e,1.);
      }`})
  const mesh=new T.Mesh(geometry,material)
  mesh.frustumCulled=false
  return mesh
}
