import * as T from 'three'

// Depth-tested additive light proxies. They never blur the rendered frame.
export function halos(clock:{value:number},moon:{value:number}){
  const geometry=new T.InstancedBufferGeometry()
  const quad=new T.PlaneGeometry(2,2)
  geometry.index=quad.index
  geometry.setAttribute('position',quad.getAttribute('position'))
  const centers:number[]=[],kind:number[]=[]
  function emit(x:number,y:number,z:number,r:number,t:number){
    centers.push(x,y,z,r);kind.push(t)
  }
  for(const s of [-1,1])for(const z of [-5.6,1.6,8.8])emit(s*3.18,1.25,z,1.36,0)
  emit(0,2.62,-9.6,2.12,1)
  emit(21.25,9.04,-37,5.3,2);emit(-27,7.87,41,5.3,2)
  for(let j=0;j<55;j++)emit(0,0,0,.021+.031*Math.cos(32*j)**2,3+j)
  geometry.instanceCount=kind.length
  geometry.setAttribute('origin',new T.InstancedBufferAttribute(new Float32Array(centers),4))
  geometry.setAttribute('kind',new T.InstancedBufferAttribute(new Float32Array(kind),1))
  const material=new T.ShaderMaterial({depthWrite:false,transparent:true,blending:T.AdditiveBlending,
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
        if(kind==1.)world.y+=.115*sin(clock*1.54);
        if(kind>=3.){
          float t=kind*123.96, a=t+clock*.21;
          float radius=1.+4.6*fract(t*.15);
          world=vec3(cos(a)*radius,mod(t*.173+.238*clock,4.6),-8.2+radius*sin(a));
          twinkle=pow(.5+.5*sin(clock*2.1+kind),2.)*smoothstep(0.,1.,world.y)*(1.-smoothstep(3.3,4.59,world.y));
        }
        vec4 view=viewMatrix*vec4(world,1.);
        view.z+=kind==0.?.218:kind==1.?.53:kind==2.?1.21:0.;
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
        float e=.155+1.03*moon;
        if(tone==1.){c=vec3(.15,.98,1.);e=(.6+.56*moon)*(.89+.11*cos(clock*2.14));}
        if(tone==2.){e=.096+.88*moon;c=vec3(1.,.72,.38);}
        if(tone>2.){c=vec3(1.,.89,.57);e=twinkle;glow=exp(-r*4.)+1.-smoothstep(.14,.43,r);}
        gl_FragColor=vec4(c*glow*e,1.);
      }`})
  const mesh=new T.Mesh(geometry,material)
  mesh.frustumCulled=false
  return mesh
}
