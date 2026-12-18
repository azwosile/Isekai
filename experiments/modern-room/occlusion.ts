import * as T from 'three'

// A short-range depth pass for furniture contacts, never sampling the frame's colours.
// All colours are in the same display RGB as the Sunlit shader.
export function contacts(renderer:T.WebGLRenderer,cam:T.PerspectiveCamera){
 const size=new T.Vector2()
 const gl=renderer.getContext() as WebGL2RenderingContext
 const samples=Math.min(4,gl.getParameter(gl.MAX_SAMPLES))
 const rt=new T.WebGLRenderTarget(1,1,{samples,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)})
 const mask=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
 const scale=new URLSearchParams(location.search).has("still")?1:2
 const maskSize=new T.Vector2()
 const pass=new T.Scene()
 const ortho=new T.OrthographicCamera(-1,1,1,-1,.1,2)
 const material=new T.ShaderMaterial({
  uniforms:{maskSize:{value:maskSize},rgbTex:{value:rt.texture},d:{value:rt.depthTexture},size:{value:size},invP:{value:cam.projectionMatrixInverse}},
  depthWrite:false,depthTest:false,
  vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`
   uniform sampler2D rgbTex,d;
   uniform vec2 size,maskSize;
   uniform mat4 invP;
   vec3 at(vec2 uv){
     float z=texture2D(d,uv).r;
     vec4 q=invP*vec4(uv*2.-1.,z*2.-1.,1.);
     return q.xyz/q.w;
   }
   vec3 tangent(vec2 uv,vec3 p,vec2 dir){
     vec3 a=at(uv+dir)-p,b=p-at(uv-dir);
     return abs(a.z)<abs(b.z)?a:b;
   }
   void main(){
     vec2 uv=(floor(gl_FragCoord.xy/maskSize*size)+.5)/size;
     float factor=0.;
     vec3 p=at(uv);
     if(-p.z<12.){
       vec3 n=normalize(cross(tangent(uv,p,vec2(1./size.x,0.)),tangent(uv,p,vec2(0.,1./size.y))));
       float radius=clamp(.30*size.y/(-p.z*invP[1][1]*2.),9.,size.y*.161);
       float angle=1.5707963*mod(gl_FragCoord.x+2.*gl_FragCoord.y,4.);
       vec2 dir=vec2(cos(angle),sin(angle));
       float occ=0.;
       for(int j=0;j<24;j++){
         float s=(float(j)+.65)/24.;
         vec2 q=uv+dir*(1.22+s*s*radius)/size;
         vec3 v=at(q)-p;
         float dis2=dot(v,v)+.000005;
         float co=max(.0,dot(n,v)*inversesqrt(dis2)-.084);
         occ+=co/(1.+dis2*21.);
         dir=mat2(-.737369,.675490,-.675490,-.737369)*dir;
       }
       float ao=clamp(occ*.101,0.,.62)*(1.-smoothstep(8.,12.,-p.z));
       factor=ao;
     }
     gl_FragColor=vec4(factor,0.,0.,1.);
   }`
 })
 pass.add(new T.Mesh(new T.PlaneGeometry(2,2),material))
 const blur=new T.Scene()
 const apply=new T.ShaderMaterial({
   uniforms:{...material.uniforms,mask:{value:mask.texture}},
   depthTest:false,depthWrite:false,vertexShader:material.vertexShader,
   fragmentShader:`
   uniform sampler2D rgbTex,d,mask;
   uniform vec2 size;
   uniform mat4 invP;
   float z(vec2 uv){
     float q=texture2D(d,uv).r*2.-1.;
     return 1./(invP[2][3]*q+invP[3][3]);
   }
   void main(){
     vec2 uv=gl_FragCoord.xy/size;
     vec3 c=texture2D(rgbTex,uv).rgb;
     float depth=z(uv);
     if(depth<12.){
       float tot=0.,occ=0.;
       for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
         vec2 off=vec2(float(x),float(y));
         vec2 q=uv+off/size;
         float dz=(depth-z(q))/(.013+depth*.006);
         float w=1./(1.+dz*dz+.13*dot(off,off));
         occ+=texture2D(mask,q).r*w;tot+=w;
       }
       c*=1.-vec3(.926,.866,.762)*(occ/tot);
     }
     gl_FragColor=vec4(c,1.);
   }`
 })
 blur.add(new T.Mesh(new T.PlaneGeometry(2,2),apply))
 return {samples,rt,resize(){
    renderer.getDrawingBufferSize(size)
    rt.setSize(size.x,size.y);maskSize.copy(size).divideScalar(scale).ceil();mask.setSize(maskSize.x,maskSize.y)
 },resolve(){
    renderer.setRenderTarget(mask);renderer.render(pass,ortho)
    renderer.setRenderTarget(null);renderer.render(blur,ortho)
 }}
}
