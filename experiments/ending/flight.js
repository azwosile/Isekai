// NO.03 — a fan of folded light, independent of the still portrait and of the print scan.
let flight;
function makeFlight(){
 const group=grp(world,0,0,0), clock={value:0}, head={value:0}, tail={value:0};
 const linear=(a,b,z)=>clamp((z-a)/(b-a));
 const span=1600, table=[], finish=.84;
 // The five loops grow along a rising axis. Tilt each winding towards the lens,
 // so that the return stroke reads even in a head-on view of the room.
 for(let i=0;i<=span;i++){
   const s=i/span, p=min(1,s/finish),u=p*(1+.09*(1-p));
   const r=.038+.462*(.67*u+.33*u*u),a=tau*5*u;
   let x=-.955+4.505*(.164*u+.836*u*u)+(1.445+.41*(1-S(.1,.65,u)))*r*sin(a);
   let y=.855+.038+.122*S(0,.152,u)+.49*S(.045,.67,u)-.22*S(.73,1,u)-r*cos(a);
   let z=mix(.094,Z,S(.02,1,u))+r*(.48*sin(a)+.49*cos(a)+.315)+.53*S(.73,.88,u)*(1-S(.94,1,u));
   if(s>finish){
     const b=(s-finish)/(1-finish),turn=tau*b*(1.16-.16*b);
     const shrink=1-S(.04,1,b);
     x=X+.369*shrink*sin(turn);
     y=mix(.785,.159,S(0,1,b));
     z=Z+.4025*shrink*cos(turn);
   }
   table.push(v(x,y,z))
 }
 const point=(k,o)=>{
    const j=clamp(k)*span,b=min(span-1,floor(j));
    return o.lerpVectors(table[b],table[b+1],j-b)
 };
 const widthAt=k=>(.017+.105*pow(min(1,k/finish),1.34))*(1-.54*S(.84,.995,k));
 const uniforms={clock,head,tail};
 const curtain=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
  transparent:true,depthWrite:false,depthTest:false,uniforms,
  vertexShader:`varying vec2 coord;void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:`uniform float clock; varying vec2 coord;
   void main(){
     float k=smoothstep(5.15,6.45,clock)*(1.-smoothstep(11.84,13.43,clock));
     float edge=smoothstep(.15,.7,length(coord-.5));
     gl_FragColor=vec4(.065,.038,.165,k*(.102+.124*edge));
   }`}));
 curtain.frustumCulled=false;curtain.renderOrder=30;group.add(curtain);
 // A feathered ribbon, a fine companion strand and their moving highlights.
 function strand(lane){
  const geo=new T.BufferGeometry(),pos=[],along=[],axes=[],indices=[],attrs=[];
  const A=v(),B=v(),axis=v();
  function center(s,o){
    point(s,o);
    const w=lane*widthAt(s)*(.13+.33*sin(31*s+.49*lane))*S(0,.04,s)*(1-S(.85,1,s));
    o.x+=w*cos(s*38);o.y+=w*sin(s*49);o.z+=w*cos(s*30)
  }
  for(let i=0;i<=span;i++){
    const s=i/span;
    center(s+.0006,A);center(s-.0006,B);
    axis.subVectors(A,B).normalize();
    center(s,A);
    for(let sign of [-1,1]){
     pos.push(A.x,A.y,A.z);axes.push(axis.x,axis.y,axis.z);
     along.push(s);attrs.push(sign,widthAt(s))
    }
    if(i){let j=2*i;indices.push(j-2,j-1,j,j,j-1,j+1)}
  }
  const attr=(a,n)=>new T.Float32BufferAttribute(a,n);
  geo.setAttribute('position',attr(pos,3));geo.setAttribute('direction',attr(axes,3));geo.setAttribute('at',attr(along,1));geo.setAttribute('edge',attr(attrs,2));geo.setIndex(indices);
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
    uniforms:{...uniforms,lane:{value:lane}},
    vertexShader:`attribute vec3 direction;attribute float at;attribute vec2 edge;
    uniform float lane,head,tail; varying vec2 st;
    void main(){
      vec4 c=modelViewMatrix*vec4(position,1.);
      vec3 d=mat3(modelViewMatrix)*direction;
      vec2 n=normalize(vec2(-d.y,d.x)+vec2(.000001));
      c.xy+=n*edge.x*max(edge.y,-c.z*.011)*(abs(lane)<.1?.96:.145);
      gl_Position=projectionMatrix*c;st=vec2(at,edge.x);
    }`,
    fragmentShader:`varying vec2 st;uniform float clock,lane,head,tail;
    void main(){
     float s=st.x,d=abs(st.y);
     float k=smoothstep(tail-.003,tail+.053,s)*(1.-smoothstep(head-.036,head,s));
     if(k<.001)discard;
     float pulse=.5+.5*cos(42.*s-clock*6.);
     vec3 ice=vec3(.29,.83,1.),rose=vec3(1.,.654,.77),honey=vec3(1.,.765,.377);
     vec3 glow=mix(ice,rose,.5+.5*cos(26.*s-clock*1.6));
     if(abs(lane)<.1){
       float haze=.067*exp(-4.7*d*d)+.133*exp(-55.*d*d);
       float core=.435*(1.-smoothstep(.008,.067,d));
       gl_FragColor=vec4(glow+.16*core,k*(haze+core)*(.84+.16*pulse)*(1.-.33*smoothstep(.82,1.,s)));
     }else{
       gl_FragColor=vec4(lane<0.?honey:ice,k*(.105+.255*pulse)*exp(-13.*d*d));
     }
    }`
  });
  material.forceSinglePass=true;
  const m=new T.Mesh(geo,material);m.renderOrder=34;group.add(m)
 }
 strand(-1);strand(0);
 // An original double-lobed fan cut from faceted translucent foil.
 const geo=new T.BufferGeometry(),verts=[],tex=[],idx=[],cols=36,rows=7;
 for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
   const u=i/cols,theta=(u-.5)*2.18,h=j/rows;
   const split=.206*pow(max(0,1-abs(u-.50)*12),1.3);
   const scallop=.065*abs(sin(u*PI*6));
   const l=(.605+scallop-split)*h;
   const x=sin(theta)*l, y=cos(theta)*l-.25;
   const z=.086*h*sin(6.28*u*3)+.025*h*cos(6.28*u*9)+.15*h*h-.07;
   verts.push(x,y,z);tex.push(u,h);
   if(i&&j){const n=j*(cols+1)+i;idx.push(n-cols-2,n-cols-1,n,n-cols-2,n,n-1)}
 }
 geo.setIndex(idx);geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setAttribute('uv',new T.Float32BufferAttribute(tex,2));geo.computeVertexNormals();
 const count=18,seq=new Float32Array(count);
 for(let i=0;i<count;i++)seq[i]=rnd();
 geo.setAttribute('phase',new T.InstancedBufferAttribute(seq,1));
 const leaves=new T.InstancedMesh(geo,new T.ShaderMaterial({
   transparent:true,depthWrite:false,side:T.DoubleSide,uniforms,
   vertexShader:`attribute float phase;varying float shade,t;varying vec2 uv0;
   void main(){
    vec3 n=normalize(mat3(viewMatrix)*mat3(instanceMatrix)*normal);
    shade=abs(dot(n,normalize(vec3(-.35,.62,1.))));
    t=phase;uv0=uv;
    gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
   }`,
   fragmentShader:`varying float shade,t;varying vec2 uv0; uniform float clock;
   void main(){
    float u=uv0.x,h=uv0.y;
    float v=abs(fract(u*12.+.5)-.5);
    float filigree=1.-smoothstep(.012,.09,v);
    float gold=smoothstep(.92,.985,h)+1.-smoothstep(.005,.04,min(u,1.-u));
    float flash=pow(shade,8.);
    float shift=sin(clock*2.1+t*42.+u*.95);
    vec3 tone=mix(vec3(1.,.54,.19),vec3(1.,.8,.42),.5+shift*.5);
    if(t>.68)tone=mix(vec3(1.,.625,.68),vec3(1.,.72,.67),.48+.47*shift);
    if(t>.8)tone=mix(vec3(.55,.87,1.),vec3(.81,.72,1.),.48+.47*shift);
    vec3 c=mix(tone,vec3(1.,.97,.83),clamp(.42*filigree+.74*gold+.45*flash,0.,1.));
    c*=.84+.17*shade+.205*flash;
    gl_FragColor=vec4(c,.57+.144*shade+.14*min(1.,gold+filigree));
   }`
 }),count);
 leaves.frustumCulled=false;leaves.renderOrder=36;leaves.material.forceSinglePass=true;
 leaves.instanceMatrix.setUsage(T.DynamicDrawUsage);group.add(leaves);
 const dummy=new T.Object3D(),p=v();
 const flecks=Array.from({length:count},(_,i)=>({tint:seq[i],birth:(i+.5*rnd())/count,angle:rnd()*tau,x:rnd()*2-1,y:rnd()*2-1,z:rnd()*2-1,size:.46+rnd()*.68,roll:(.49+rnd()*.77)*(i%2?-1:1)}));
 // Separate broad glints and pinpricks from the folded fragments.
 const sparkCount=690,particles=new T.BufferGeometry(),data=new Float32Array(sparkCount*3),glints=new Float32Array(sparkCount*3);
 const dust=Array.from({length:sparkCount},(_,i)=>({birth:rnd(),a:rnd()*tau,r:pow(rnd(),1.7)*1.76,rate:rnd()*2.6+.5,sz:rnd()*.13+.072,type:i%39?0:1}));
 particles.setAttribute('position',new T.BufferAttribute(data,3).setUsage(T.DynamicDrawUsage));
 particles.setAttribute('glint',new T.BufferAttribute(glints,3).setUsage(T.DynamicDrawUsage));
 const stars=new T.Points(particles,new T.ShaderMaterial({
   transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{height:{value:ren.domElement.height}},
   vertexShader:`attribute vec3 glint;uniform float height; varying vec2 st;
    void main(){
     vec4 eye=modelViewMatrix*vec4(position,1.);
     gl_Position=projectionMatrix*eye;
     gl_PointSize=clamp(glint.x*height*projectionMatrix[1][1]/(-2.*eye.z),1.,98.);
     st=glint.yz;
    }`,
    fragmentShader:`varying vec2 st;
    void main(){
      vec2 q=abs(gl_PointCoord-.5)*2.;
      float d=length(q);
      float k=exp(-5.*d*d)*.34+exp(-24.*d*d);
      if(st.y>.5)k+=pow(max(0.,1.-min(q.x,q.y)*10.-max(q.x,q.y)),2.)*1.8;
      vec3 c=st.y<-.5?vec3(.46,.91,1.):vec3(1.,.804,.489);
      gl_FragColor=vec4(c,st.x*k);
    }`
 }));
 stars.renderOrder=37;stars.frustumCulled=false;group.add(stars);
 const halo=(x,y,z,sz,tint)=>{const m=glow(group,x,y,z,sz,tint,0);m.renderOrder=33;return m};
 const guiding=halo(0,0,0,.092,0xffe7ab),aurora=halo(X,.26,Z,1.05,0xefa0c9);
 const ripples=[0,1,2].map(i=>{
   const mat=new T.MeshBasicMaterial({color:[0xffde94,0xffb1df,0xa3edff][i],transparent:true,depthWrite:false,blending:T.AdditiveBlending});
   const m=ring(group,X,.168+.02*i,Z,.48,.004,mat);m.renderOrder=35;return m
 });
 function distance(tm,offset){
   return (tm-5.52-4.66*offset)/(5.53-3.14*offset)
 }
 function update(tm){
   group.visible=tm>5.14&&tm<13.45;
   if(!group.visible)return;
   clock.value=tm;
   const top=distance(tm,0),last=distance(tm,1);
   head.value=top;tail.value=last-.26*(1-S(.32,1,last));
   point(top,guiding.position);
   guiding.scale.setScalar(.075+.254*clamp(top));
   guiding.material.opacity= .47*S(0,.024,top)*(1-S(.94,1.025,top));
   aurora.material.opacity=.36*S(10.14,10.94,tm)*(1-S(12.02,13.23,tm));
   ripples.forEach((m,i)=>{
     const a=linear(10.52+i*.604,11.96+i*.604,tm);
     m.scale.setScalar(.05+.99*(1-(1-a)**2));m.material.opacity=.53*sin(a*PI)
   });
   let shown=0;
   for(let j=0;j<count;j++){
     const f=flecks[j],k=distance(tm,f.birth);
     if(k<=0||k>=1)continue;
     const a=tm*f.roll+f.angle;
     const fade=S(0,.034,k)*(1-S(.92,1,k)),span=widthAt(k);
     const w=span*fade;
     point(k,p);
     dummy.position.set(p.x+(f.x+.27*cos(2.6*a))*w,p.y+(f.y+.26*sin(a*2.1))*w,p.z+f.z*w);
     dummy.rotation.set(.73*sin(1.68*a)-.23,1.06*sin(a),a*1.45,'ZYX');
     dummy.scale.setScalar((w*.83+.005*fade)*f.size);
     dummy.updateMatrix();seq[shown]=f.tint;leaves.setMatrixAt(shown++,dummy.matrix)
   }
   leaves.count=shown;leaves.instanceMatrix.needsUpdate=true;geo.attributes.phase.needsUpdate=true;
   let n=0;
   for(let j=0;j<sparkCount;j++){
     const f=dust[j],k=distance(tm,f.birth);
     if(k<=0||k>=1)continue;
     const a=f.a+tm*f.rate,w=widthAt(k);
     const fade=S(0,.026,k)*(1-S(.96,1,k));
     point(k,p);const r=w*f.r*fade;
     const pulse=.33+.67*pow(.5+.5*cos(a*3),3);
     data[n]=p.x+sin(a+.71)*r;data[n+1]=p.y+cos(a)*r;data[n+2]=p.z+sin(2*a+.4)*r;
     glints[n]=w*(f.type?1.09:f.sz*1.89)*(.7+.5*pulse);
     glints[n+1]=fade*pulse*(f.type?.72:.61)*(1-.58*S(.82,.955,k));
     glints[n+2]=f.type?1:j%3?0:-1;
     n+=3
   }
   particles.setDrawRange(0,n/3);
   particles.attributes.position.needsUpdate=true;particles.attributes.glint.needsUpdate=true
 }
 return {update,group}
}

