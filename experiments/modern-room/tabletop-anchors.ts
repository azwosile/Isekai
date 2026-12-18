// Canonical tabletop bounds & Stage B (15-20 cm Q-figurine) mounting anchors
// for the Living Room Giant Photo Table in ModernRoomScene / WhiteTide.
// Coordinates use Three.js Y-up metres matching apartment.ts & living-room.ts.

export interface Vec3Anchor {
  x: number
  y: number
  z: number
}

export interface TabletopPropAnchor extends Vec3Anchor {
  radius: number
  yaw: number
  label: string
}

export interface PhotoSlotAnchor extends Vec3Anchor {
  w: number
  d: number
  yaw: number
  tile: number
  label: string
}

export const TABLETOP_BOUNDS = {
  centerX: 0.18,
  centerZ: 7.52,
  width: 4.4,
  depth: 2.05,
  minX: -2.02,
  maxX: 2.38,
  minZ: 6.495,
  maxZ: 8.545,
  surfaceY: 0.827,
  slabThickness: 0.14,
  // Safe walkable inset for a 15-20 cm tall Q-figurine (approx. 5 cm capsule radius).
  figurineInset: 0.08,
  figurineHeightRangeM: [0.15, 0.2] as const,
} as const

export const TABLETOP_ANCHORS = {
  coordinateSystem: 'Three.js Y-up metres (shared with ModernRoomScene WhiteTide apartment)',
  bounds: TABLETOP_BOUNDS,
  safeWalkableBox: {
    minX: TABLETOP_BOUNDS.minX + TABLETOP_BOUNDS.figurineInset,
    maxX: TABLETOP_BOUNDS.maxX - TABLETOP_BOUNDS.figurineInset,
    minZ: TABLETOP_BOUNDS.minZ + TABLETOP_BOUNDS.figurineInset,
    maxZ: TABLETOP_BOUNDS.maxZ - TABLETOP_BOUNDS.figurineInset,
    y: TABLETOP_BOUNDS.surfaceY,
  },
  // Stage B Q-figurine spawn & mini 3D printer terminal on tabletop
  miniPrinter: {
    base: { x: -1.56, y: 0.827, z: 6.94 },
    radius: 0.24,
    yaw: 0.18,
    figurineSpawn: { x: -1.24, y: 0.827, z: 7.06, yaw: 1.18 },
    label: 'mini-3d-printer',
  },
  // Adjustable desk lamp (light/shadow bridge puzzle hook)
  adjustableLamp: {
    base: { x: -1.58, y: 0.827, z: 8.12 },
    radius: 0.2,
    yaw: -0.58,
    headPos: { x: -1.28, y: 1.32, z: 7.90 },
    lightTarget: { x: -0.82, y: 0.827, z: 7.62 },
    label: 'adjustable-desk-lamp',
  },
  // Polaroid instant camera (Stage 1 opening cue)
  polaroidCamera: {
    x: 1.84,
    y: 0.827,
    z: 6.92,
    radius: 0.22,
    yaw: -2.42,
    label: 'polaroid-camera',
  } satisfies TabletopPropAnchor,
  // Subtle Stage 1 tabletop props & puzzle cues
  props: {
    pocketWatch: { x: 1.24, y: 0.827, z: 6.76, radius: 0.09, yaw: 0.42, label: 'pocket-watch-0217' },
    craftScissors: { x: 0.44, y: 0.827, z: 8.22, radius: 0.14, yaw: -0.36, label: 'craft-scissors' },
    magnet: { x: -0.44, y: 0.827, z: 6.80, radius: 0.10, yaw: 0.65, label: 'horseshoe-magnet' },
    woodenRuler: { x: -0.84, y: 0.827, z: 7.86, radius: 0.24, yaw: 0.24, label: 'wooden-scale-ruler' },
    pictureBook: { x: 1.38, y: 0.827, z: 7.98, radius: 0.28, yaw: -0.18, label: 'open-picture-book' },
  } satisfies Record<string, TabletopPropAnchor>,
  // Key Polaroid slots along the central corridor of the table for Stage B photo bridging
  photoBridgeSlots: [
    { x: -0.62, y: 0.827, z: 7.46, w: 0.36, d: 0.30, yaw: -0.12, tile: 0, label: 'stage1-ginkgo-entry-polaroid' },
    { x: 0.18, y: 0.827, z: 7.52, w: 0.38, d: 0.32, yaw: 0.06, tile: 1, label: 'central-bridge-polaroid' },
    { x: 0.94, y: 0.827, z: 7.44, w: 0.36, d: 0.30, yaw: -0.09, tile: 2, label: 'moon-arch-polaroid' },
  ] satisfies PhotoSlotAnchor[],
  // Single-ramp exit edge from the giant photo table toward the corner giant 3D printer
  giantPrinterRoute: {
    rampTakeoffEdge: { x: -1.78, y: 0.827, z: 6.495 },
    cornerPrinterDock: { x: -2.57, y: 0.84, z: 5.00 },
    cornerPrinterCenter: { x: -2.62, y: 0.84, z: 4.58 },
    cornerPrinterBounds: { minX: -3.52, maxX: -1.62, minZ: 4.16, maxZ: 5.02, topY: 2.38 },
    horizontalSpanM: 1.69,
  },
  // Doorway threshold connecting bedroom to living room
  doorwayToBedroom: {
    centerX: 2.335,
    z: 4.043,
    clearWidthM: 1.482,
    clearHeightM: 2.465,
  },
} as const
