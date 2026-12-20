import { Raycaster, Vector3, type Intersection, type Mesh } from 'three'
import { TABLETOP_BOUNDS } from './tabletop-anchors.ts'

// Static prints are curled and layered. Sample the visible sheet, not a global
// height offset, so bare wood and moving platforms keep their own elevations.
// This contact correction is visual only and never changes jump physics.
export function createPrintContact(prints: Mesh) {
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  const hits: Intersection[] = []
  let lastX = NaN, lastZ = NaN, height = -Infinity
  return (x: number, z: number, ground: number) => {
    if (z < TABLETOP_BOUNDS.minZ || ground > TABLETOP_BOUNDS.surfaceY + 0.04) return ground
    if (x !== lastX || z !== lastZ) {
      lastX = x
      lastZ = z
      ray.ray.origin.set(x, TABLETOP_BOUNDS.surfaceY + 0.1, z)
      hits.length = 0
      ray.intersectObject(prints, false, hits)
      height = hits[0]?.point.y ?? -Infinity
    }
    return Math.max(ground, height)
  }
}
