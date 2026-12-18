import {TABLETOP_BOUNDS} from './tabletop-anchors.ts'

export type Block=[number,number,number,number,number,number?]
// X min, X max, Z min, Z max, height, optional bottom elevation.
export const livingSolids:Block[]=[
 [-4.84,1.59,3.94,4.15,3.2],[3.08,4.84,3.94,4.15,3.2],[1.59,3.08,3.94,4.15,3.2,2.465],
 [-4.84,-4.48,4.12,11.32,3.2],[4.48,4.84,4.12,11.32,3.2],[-4.84,4.84,11.01,11.32,3.2],
 [TABLETOP_BOUNDS.minX,TABLETOP_BOUNDS.maxX,TABLETOP_BOUNDS.minZ,TABLETOP_BOUNDS.maxZ,1.22], // giant photo table
 [-1.66,2.04,9.71,10.94,1.35], // sofa
 [-2.35,-1.74,9.99,10.55,1.95], // pleated floor lamp
 [-4.46,-3.64,9.87,10.97,1.82], // fig tree
 [-4.52,-3.94,4.17,5.28,2.69], // north-west curtain + sill corner
 [-4.52,-4.06,5.24,10.24,.55], // west window sill
 [-3.52,-1.62,4.16,5.02,2.42], // corner giant 3D printer station & cabinet
 [3.96,4.51,5.66,9.56,2.78], // east bookcase library
 [2.75,4.28,9.40,10.96,1.50], // reading chair + footstool
 [3.74,4.49,4.19,4.97,1.48], // north-east ficus
]
export const photoTable={
 x:TABLETOP_BOUNDS.centerX,
 z:TABLETOP_BOUNDS.centerZ,
 w:TABLETOP_BOUNDS.width,
 d:TABLETOP_BOUNDS.depth,
 y:TABLETOP_BOUNDS.surfaceY,
}
