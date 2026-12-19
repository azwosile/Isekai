import * as T from 'three'
import {Builder} from './forms.ts'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {STONE as S, LIP as W, BRASS as A, TEAL as Q, BARK as B, SHINE as H} from './roomLight.ts'
import {TABLETOP_ANCHORS, TABLETOP_BOUNDS} from './tabletop-anchors.ts'
import {loungeWindow} from './lounge-window.ts'
import {furnish} from './lounge-furnish.ts'
import {oakTable, photographs, tabletopProps, type MovingPrints, type PhotoTableOptions} from './photo-table.ts'

export interface LivingRoomOptions extends PhotoTableOptions {
  readonly moving?: MovingPrints
  readonly sharedFoliageGeo?: T.BufferGeometry
  readonly materials?: {
    readonly living?: T.Material
    readonly exterior?: T.Material
    readonly foliage?: T.Material
  }
}

export async function livingRoom(paint:T.ShaderMaterial, options?:LivingRoomOptions){
 const root=new T.Group(), decor=new T.Group(), exterior=new T.Group()
 const livingMat=options?.materials?.living??paint
 const g=new Builder()
 const tableBuilder=new Builder()
 const box=(c:number,x:number,y:number,z:number,w:number,h:number,d:number,t=0,r=0)=>{
   if(r)g.add(new RoundedBoxGeometry(w,h,d,1,r),c,x,y,z,t)
   else g.box(c,x,y,z,w,h,d,t)
 }
 const cylinder=(c:number,x:number,y:number,z:number,r:number,h:number,top=r,t=0)=>g.disk(c,x,y,z,r,h,top,t,20)

 // Architectural shell of the expanded Living Room (x: -4.48..4.48, z: 4.126..11.08, y: 0..2.865).
 // Floor top sits at y = 0.000 (SLOT 0, tone 0) so oak planks continue seamlessly through the doorway!
 box(S,0,-.09,7.60,9.20,.18,7.24,0)
 // Ceiling underside sits at y = 2.865 matching the bedroom ceiling height.
 box(S,0,2.925,7.60,9.20,.12,7.24,.14)

 // North shared-wall outer wings beyond the bedroom width (x < -3.42 and x > +3.42) + living-room trim.
 box(S,-4.00,1.43,4.043,1.22,2.91,.166,.09)
 box(S,4.00,1.43,4.043,1.22,2.91,.166,.09)
 box(B,-1.47,.075,4.155,6.04,.15,.07,.12)
 box(B,3.82,.075,4.155,1.42,.15,.07,.12)
 box(W,0,2.80,4.165,9.02,.10,.09,.15)

 // East solid plaster wall + baseboard + crown molding.
 box(S,4.56,1.43,7.60,.16,2.91,7.24,.09)
 box(B,4.455,.075,7.60,.06,.15,7.04,.12)
 box(W,4.44,2.80,7.60,.08,.10,7.04,.14)

 // Large woven area rug beneath the giant photo table (matches walk-space.ts ground elevation).
 box(Q,TABLETOP_BOUNDS.centerX,.011,TABLETOP_BOUNDS.centerZ,6.02,.022,3.36,-.16,.008)

 // West wall with panoramic rain-streaked window, curtains, distant skyline, and outdoor tree.
 const win=loungeWindow(g,decor,exterior,paint,{
   sharedFoliageGeo:options?.sharedFoliageGeo,
   exteriorMat:options?.materials?.exterior,
   foliageMat:options?.materials?.foliage,
 })

 // Rear feature wall, artwork, sofa, reading chair, bookcase, pleated lamp, plants & corner giant 3D printer.
 furnish(g)

 // Hero centerpiece separated into foreground table mesh (renderOrder=-2) so hardware Early-Z
 // rejects occluded wall/floor/furniture fragments behind the giant oak table!
 oakTable(tableBuilder)
 tabletopProps(tableBuilder,decor,paint,options?.moving,options)

 // Ceiling oak lighting rail & 3 symmetric warm brass/linen pendant lamps centered above the giant photo table.
 box(B,TABLETOP_BOUNDS.centerX,2.825,TABLETOP_BOUNDS.centerZ,2.52,.075,.14,.14,.012)
 for(const px of [-.78,.18,1.14]){
   cylinder(A,px,2.775,TABLETOP_BOUNDS.centerZ,.045,.035,.045,.16)
   g.stem(A,[px,2.76,TABLETOP_BOUNDS.centerZ],[px,2.14,TABLETOP_BOUNDS.centerZ],.011,.011,.12)
   cylinder(A,px,2.14,TABLETOP_BOUNDS.centerZ,.042,.05,.032,.18)
   // Tapered warm linen-glass dome shade + glowing warm filament bulb.
   cylinder(W,px,2.04,TABLETOP_BOUNDS.centerZ,.21,.15,.08,.16)
   g.add(new T.TorusGeometry(.21,.008,6,24).rotateX(Math.PI/2),A,px,1.965,TABLETOP_BOUNDS.centerZ,.18)
   cylinder(H,px,1.98,TABLETOP_BOUNDS.centerZ,.058,.04,.045,2)
 }

 const table=tableBuilder.build(livingMat)
 table.renderOrder=-2
 const model=g.build(livingMat)
 model.renderOrder=-1
 root.add(table,model,win.outsideTree)

 // Scattered & layered Polaroid and picture-book photographs covering the giant table.
 const paper=await photographs(paint,options?.moving,options)
 root.add(paper.prints)
 // Photo drop shadows live in decor so they never write to the shadow depth map.
 decor.add(paper.shade)

 return {
   root,
   decor,
   exterior,
   table,
   model,
   outsideTree:win.outsideTree,
   prints:paper.prints,
   get atlas(){
     return paper.atlas
   },
   anchors:TABLETOP_ANCHORS,
   palette(index:number){
     paper.palette(index)
   },
   setQuality(q:0|1|2){
     paper.setQuality(q)
   },
   ready:Promise.resolve()
 }
}
