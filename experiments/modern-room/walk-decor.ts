import * as T from 'three'
import {Builder} from './forms.ts'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import {STONE as S, LIP as W, BRASS as A, TEAL as Q, LEAF as L, BARK as B, CRYSTAL as C, GUIDE as K, INSET as I, EDGE as E} from './roomLight.ts'

// The side that was originally left open for the architectural cameras.
export function returnWall(mat:T.Material){
 const m=new Builder(),{sin,cos,PI}=Math
 const box=(c:number,x:number,y:number,z:number,w:number,h:number,d:number,t=0,r=0)=>{
   if(r)m.add(new RoundedBoxGeometry(w,h,d,1,r),c,x,y,z,t)
   else m.box(c,x,y,z,w,h,d,t)
 }
 const circle=(c:number,x:number,y:number,z:number,r:number,d:number,t=0)=>m.add(new T.CylinderGeometry(r,r,d,28).rotateX(PI/2),c,x,y,z,t)
 const torus=(c:number,x:number,y:number,z:number,r:number,d:number,t=0)=>m.add(new T.TorusGeometry(r,d,6,28),c,x,y,z,t)
 const book=(x:number,y:number,z:number,j:number)=>{
   const h=.215+.038*Math.abs(sin(j*2.1+1))
   const col=[Q,W,L,I,E,A][j%6]!
   box(col,x,y+h*.5,z,.054,h,.215,j%6===2?-.76:.08,.006)
   box(W,x,y+h*.5,z-.102,.038,h-.014,.014,.32)
   box(A,x,y+h*.72,z-.11,.046,.014,.006,.16)
 }
 // Shared wall opens into the living room. Keep the room's original edge at z=3.96.
 box(S,-.934,1.43,4.043,4.972,2.91,.166,.09)
 box(S,3.283,1.43,4.043,.274,2.91,.166,.09)
 box(S,2.349,2.704,4.043,1.594,.362,.166,.09)
 box(B,-.934,.075,3.925,4.972,.15,.075,.12)
 box(B,3.283,.075,3.925,.274,.15,.075,.12)
 for(const x of [1.55,3.12]){
   box(B,x,1.254,4.04,.087,2.508,.297,.18,.012)
   box(A,x,1.254,3.883,.012,2.49,.011,.11)
   box(A,x,1.254,4.197,.012,2.49,.011,.11)
 }
 box(B,2.335,2.514,4.04,1.655,.091,.297,.17,.012)
 box(A,2.335,2.514,3.884,1.578,.012,.012)
 box(A,2.335,2.514,4.197,1.578,.012,.012)
 // Flush low threshold plate between bedroom and living room floorboards.
 box(B,2.335,.005,4.04,1.514,.010,.22,.22,.003)
 box(A,2.335,.011,4.04,1.49,.003,.024,.14)
 box(W,0,2.772,3.914,6.85,.104,.093,.17)
 for(const s of [-1,1]){
   box(W,s*3.325,2.778,2.59,.086,.114,2.73,.062)
   box(B,s*3.332,.064,2.57,.074,.128,2.73)
 }
 // Built-in wardrobe, oak ribs and recessed handles.
 box(B,-2.584,1.255,3.663,1.46,2.51,.583,.02,.019)
 for(const x of [-2.93,-2.24]){
   box(W,x,1.315,3.359,.664,2.268,.049,.093,.012)
   box(E,x,1.315,3.329,.58,2.166,.024,.35,.006)
   for(let j=0;j<10;j++)box(W,x-.252+j*.056,1.313,3.311,.035,2.13,.024,.146)
   box(B,x+(x<-2.6?.236:-.236),1.122,3.274,.052,.426,.056,.22,.013)
   box(A,x+(x<-2.6?.236:-.236),1.122,3.241,.033,.175,.019,.23)
 }
 // Walnut record cabinet with brass feet and a pair of near-field monitors.
 for(const x of [-1.18,1.18])for(const z of [3.515,3.825])m.disk(A,x,.085,z,.029,.17,.037)
 box(B,0,.439,3.673,2.698,.558,.487,-.127,.018)
 box(K,0,.442,3.429,2.613,.46,.012,-.26)
 for(let j=0;j<4;j++){
   const x=-.981+j*.655
   if(j===1||j===2){
     box(B,x,.442,3.411,.646,.464,.044,.26,.011)
     box(A,x,.612,3.376,.241,.022,.03,.13,.005)
   }else{
     for(let k=0;k<9;k++){
       const a=x-.264+k*.066,h=.32+.056*sin(k*4)
       box([Q,W,K,I,L][k%5]!,a,.212+h*.5,3.437,.059,h,.143,k%5===4?-.78:.046)
       box(A,a,.281,3.364,.041,.012,.006)
     }
   }
 }
 box(B,0,.734,3.68,2.747,.046,.528,.42,.01)
 for(const x of [-1.09,1.09]){
   box(B,x,.963,3.661,.294,.408,.305,.243,.012)
   box(K,x,.963,3.496,.268,.386,.043,-.2,.017)
   for(const [y,r] of [[.899,.099],[1.079,.045]] as const){
     circle(K,x,y,3.467,r,.033,.11)
     torus(A,x,y,3.449,r-.006,.004)
     circle(K,x,y,3.446,r*.62,.025,-.377)
     m.oval(K,x,y,3.434,r*.38,r*.38,r*.186,0,10,6)
   }
 }
 box(B,0,.812,3.659,.754,.11,.443,.241,.022)
 box(K,0,.867,3.659,.718,.016,.428)
 m.disk(K,.064,.886,3.66,.195,.029,.195,-.46)
 for(let i=0;i<5;i++)m.add(new T.TorusGeometry(.082+.021*i,.002,4,24).rotateX(Math.PI/2),K,.064,.902,3.66,.35)
 m.disk(L,.064,.906,3.66,.069,.008,.069,-.73)
 m.disk(A,.064,.916,3.66,.009,.021)
 m.disk(A,-.269,.921,3.77,.043,.091)
 m.stem(W,[-.27,.957,3.77],[-.156,.932,3.554],.009,.009)
 box(A,-.156,.924,3.554,.034,.034,.064)
 for(let j=0;j<3;j++)m.disk(j===2?C:A,.31,.892,3.52+.049*j,.013,.038)
 for(let j=0;j<6;j++)book(-.836+.068*j,.759,3.647,j)
 // Circular sun and moon inlay. The clock repeats the desk's 02:17.
 circle(B,0,1.837,3.903,.606,.095,.28)
 circle(Q,0,1.837,3.851,.577,.021,-.16)
 torus(A,0,1.837,3.821,.556,.012,.22)
 for(let i=0;i<60;i++){
   const a=i*PI/30
   m.add(new T.BoxGeometry(i%5?.005:.021,i%5?.02:.059,.009).rotateZ(-a),i%5?W:A,sin(a)*.494,1.837+cos(a)*.494,3.828,.33)
 }
 for(const [a,len,c] of [[2.283*PI/6,.266,A],[17*PI/30,.391,W]] as const)
   m.stem(c,[0,1.837,3.78],[-sin(a)*len,1.837+cos(a)*len,3.768],.017,.009)
 circle(A,0,1.837,3.767,.04,.034)
 for(const x of [-.887,.887]){
   m.seal(A,x,1.838,3.907,.102,.188,.246)
   m.seal(W,x*1.273,1.672,3.907,.044,.067)
   m.seal(Q,x*1.169,2.066,3.907,.049,.076)
 }
 // A closed front door with a spyhole, letter slot, latch and brass threshold.
 box(B,4.202,1.104,.782,1.156,2.222,.067,.14)
 box(Q,4.202,1.081,.736,1.031,2.116,.058,-.138)
 for(const [y,h] of [[.431,.56],[1.438,1.235]] as const){
   box(I,4.202,y,.692,.856,h,.046,.038)
   box(Q,4.202,y,.665,.777,h-.083,.044,.067)
 }
 circle(A,4.202,1.57,.626,.038,.035)
 circle(K,4.202,1.57,.602,.019,.015)
 box(A,4.2,.71,.628,.366,.096,.053,.04,.006)
 box(K,4.2,.71,.597,.313,.037,.014)
 box(A,4.563,1.098,.615,.081,.258,.046,.022,.011)
 m.stem(A,[4.56,1.149,.596],[4.56,1.149,.518],.022,.022)
 m.stem(A,[4.56,1.149,.518],[4.406,1.149,.518],.02,.026)
 box(B,4.192,.012,.713,1.135,.023,.109,.184)
 // Small abstract print on the long return wall.
 box(B,3.314,1.728,2.146,.079,.999,1.344,.16)
 box(W,3.268,1.728,2.146,.028,.933,1.276,.25)
 box(E,3.246,1.728,2.146,.018,.786,1.11,.03)
 m.stem(A,[3.23,1.831,2.068],[3.216,1.831,2.068],.197,.197)
 for(let j=0;j<7;j++)box(j%3?Q:W,3.208-j*.002,1.658-.041*j,2.146+sin(j*4)*.069,.018,.035,.948-.032*j,.178)
 return m.build(mat)
}
