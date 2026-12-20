import * as T from 'three'
import {livingSolids, type Block} from './living-solids.ts'

// Fixed obstacles in the room's XZ plane, in metres. The doorway is shared by the two floor plans.
export const radius=.304
const bedroomSolids:Block[]=[
 [-4,-3.31,-3,4.02,3.2],[-3.42,3.5,-3,-2.48,3.2],
 [3.31,3.57,-2.7,-.769,3.1],[3.31,3.57,.535,4.05,3.1],[3.3,3.6,-.81,.59,3.1,2.186],
 [3.49,6,.78,4.1,3.1],[3.5,6,-3,-1.62,3.1],[5.68,6,-1.8,1,3.1],
 [-3.18,-.916,-1.98,1.5,1.11],[-3.18,-.925,-1.98,-.82,1.52],
 [-.945,-.16,-1.8,-1.15,1.63],[-1.62,.62,-2.48,-1.73,1.33],
 [.421,3.2,-2,-1.025,.931],[1.11,2.44,-1.81,-1.62,1.79],
 [.23,.7,-1.89,-1.42,1.78],[2.53,3.24,-1.8,-1.115,1.27],
 [1.319,2.206,-.55,.30,.71],[1.32,2.01,-.03,.299,1.238],
 [3.8,5.45,-1.627,-.813,1.03],[4.12,5.1,-1.62,-1.18,1.94],
 [4.017,4.48,-.826,-.517,.174],[4.85,5.68,-.26,.56,.754],[5.03,5.66,-1.14,-.59,1.59],
 [-3.36,-1.86,3.322,4,2.58],[-1.36,1.35,3.409,4,.79],
 [-1.38,-.866,3.422,3.98,1.15],[.86,1.36,3.422,3.98,1.15],
 [-.6,.57,3.438,3.968,1.026]
]
const solids:Block[]=bedroomSolids.concat(livingSolids)
// Each furnished scene can extend the base layout without mutating the demo's pathfinding grid.
export function withRoomObstacles(...extra:Block[]):readonly Block[]{
 return solids.concat(extra)
}
export function walkable(x:number,z:number,margin=0,obstacles:readonly Block[]=solids){
 const inside=z>=4.03
   ? x>=-4.48&&x<=4.48&&z<=11.01
   : z>=-2.48&&x>=-3.31&&x<=5.68
 if(!inside)return false
 for(const [l,r,t,b,,k] of obstacles){
   if(k)continue
   const u=x-Math.max(l,Math.min(r,x)), v=z-Math.max(t,Math.min(b,z))
   if(u*u+v*v<(radius+margin)**2-1e-8)return false
 }
 return true
}
export function slide(p:T.Vector3,dx:number,dz:number,obstacles:readonly Block[]=solids){
 const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.044))
 for(let j=0;j<n;j++){
   let x=p.x+dx/n,z=p.z+dz/n
   for(let i=0;i<3;i++){
     let moved=false
     for(const [l,r,t,b,,k] of obstacles){
       if(k)continue
       const u=x-Math.max(l,Math.min(r,x)),v=z-Math.max(t,Math.min(b,z))
       const sq=u*u+v*v
       if(sq>=radius*radius||sq<1e-10)continue
       const scale=radius/Math.sqrt(sq)-1
       x+=u*scale;z+=v*scale;moved=true
     }
     if(!moved)break
   }
   if(walkable(x,z,0,obstacles)){p.x=x;p.z=z}
 }
}
export function ground(x:number,z:number){
 if(z>3.94){
   const edge=Math.min(3.01-Math.abs(x-.18),1.679-Math.abs(z-7.52))
   return .022*T.MathUtils.smoothstep(edge,-.04,.055)
 }
 const edge=Math.min(x+2.525,2.225-x,z+1.025,1.525-z)
 return .039*T.MathUtils.smoothstep(edge,-.077,.055)
}
// A small sampled floor graph supports mouse or touch travel around the furniture.
const step=.125,W=83,H=110,N=W*H
const X=(v:number)=>v%W*step-4.5,Z=(v:number)=>Math.floor(v/W)*step-2.5
const grid=Uint8Array.from({length:N},(_,v)=>+walkable(X(v),Z(v),.005))
const straight=(x:number,z:number,a:number,b:number)=>{
 const n=Math.ceil(Math.hypot(a-x,b-z)/.035)
 for(let i=1;i<=n;i++)if(!walkable(x+(a-x)*i/n,z+(b-z)*i/n))return false
 return true
}
export function route(p:T.Vector3,x:number,z:number){
 const nearest=(a:number,b:number,from=false)=>{
   let idx=-1,best=from?.31:.46
   for(let v=0;v<N;v++){
     if(!grid[v])continue
     const d=Math.hypot(X(v)-a,Z(v)-b)
     if(d<best&&(!from||straight(a,b,X(v),Z(v)))){best=d;idx=v}
   }
   return idx
 }
 const start=nearest(p.x,p.z,true),end=nearest(x,z)
 if(start<0||end<0)return []
 const nodes=[start],parent=new Int32Array(N).fill(-1)
 parent[start]=start
 for(let h=0;h<nodes.length&&parent[end]===-1;h++){
   const a=nodes[h]!, ax=a%W
   for(const b of [a-W,a+W,a+1,a-1,a+W+1,a+W-1,a-W+1,a-W-1]){
     if(b<0||b>=N||Math.abs((b%W)-ax)>1)continue
     if(grid[b]&&parent[b]===-1&&straight(X(a),Z(a),X(b),Z(b))){
       parent[b]=a;nodes.push(b)
     }
   }
 }
 if(parent[end]===-1)return []
 const path=[]
 for(let v=end;;v=parent[v]!){
   path.push(new T.Vector3(X(v),0,Z(v)))
   if(v===start)break
 }
 const simple=[]
 let prev=p
 while(path.length){
   let i=0
   while(i<path.length-1&&!straight(prev.x,prev.z,path[i]!.x,path[i]!.z))i++
   prev=path[i]!
   simple.push(prev);path.length=i
 }
 return simple
}
