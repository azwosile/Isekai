import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { sheet } from './paper.ts'

export const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const cache = new Map<number, T.MeshStandardMaterial>()
export type Paint = number | T.Material
export function material(c: Paint) {
  if (typeof c !== 'number') return c
  if (!cache.has(c)) cache.set(c, new T.MeshStandardMaterial({ color: c, roughness: 0.74 }))
  return cache.get(c)!
}
export function group(p: T.Object3D, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  p.add(g)
  g.position.set(x, y, z)
  return g
}
export function mesh(p: T.Object3D, g: T.BufferGeometry, c: Paint, x: number, y: number, z: number) {
  const m = new T.Mesh(g, material(c))
  m.position.set(x, y, z)
  m.receiveShadow = true
  m.castShadow = !(m.material instanceof T.MeshBasicMaterial)
  p.add(m)
  return m
}
export function box(p: T.Object3D, c: Paint, x: number, y: number, z: number, w: number, h: number, d: number, r = 0) {
  const g = r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d)
  return mesh(p, g, c, x, y, z)
}
export function orb(p: T.Object3D, c: Paint, x: number, y: number, z: number, w: number, h = w, d = w) {
  const m = mesh(p, new T.SphereGeometry(1, 20, 12), c, x, y, z)
  m.scale.set(w, h, d)
  return m
}
export function cyl(p: T.Object3D, c: Paint, x: number, y: number, z: number, r: number, h: number, top = r, n = 28) {
  return mesh(p, new T.CylinderGeometry(top, r, h, n), c, x, y, z)
}
export function stick(p: T.Object3D, c: Paint, a: number[], b: number[], radius: number) {
  const A = v(a[0], a[1], a[2]), B = v(b[0], b[1], b[2]), d = B.clone().sub(A)
  const m = cyl(p, c, 0, 0, 0, radius, d.length(), radius, 12)
  m.quaternion.setFromUnitVectors(v(0, 1, 0), d.normalize())
  m.position.lerpVectors(A, B, 0.5)
  return m
}
export function rim(p: T.Object3D, c: Paint, x: number, y: number, z: number, r: number, d: number) {
  return mesh(p, new T.TorusGeometry(r, d, 8, 44), c, x, y, z)
}
export const basic = (c: number) => new T.MeshBasicMaterial({ color: c })
export function art(
  p: T.Object3D,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  draw: (c: CanvasRenderingContext2D) => void,
  lit = true,
) {
  const c = sheet(768, Math.round((768 * h) / w))
  c.scale(c.canvas.width / 768, c.canvas.height / 768)
  draw(c)
  const tex = new T.CanvasTexture(c.canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  const m = lit
    ? new T.MeshStandardMaterial({ map: tex, transparent: true })
    : new T.MeshBasicMaterial({ map: tex, transparent: true })
  const plane = mesh(p, new T.PlaneGeometry(w, h), m, x, y, z)
  plane.castShadow = false
  return plane
}
let softTex: T.CanvasTexture | null = null
function getSoftContactTex(): T.CanvasTexture {
  if (softTex) return softTex
  const shade = sheet(128, 128)
  const fade = shade.createRadialGradient(64, 64, 0, 64, 64, 64)
  fade.addColorStop(0, '#2f183ed9')
  fade.addColorStop(0.39, '#4a202b88')
  fade.addColorStop(1, '#2f183e00')
  shade.fillStyle = fade
  shade.fillRect(0, 0, 128, 128)
  softTex = new T.CanvasTexture(shade.canvas)
  return softTex
}
export function contact(p: T.Object3D, x: number, y: number, z: number, w: number, d: number, alpha = 0.65) {
  const m = new T.MeshBasicMaterial({ map: getSoftContactTex(), transparent: true, depthWrite: false, opacity: alpha })
  const o = new T.Mesh(new T.PlaneGeometry(w, d), m)
  o.position.set(x, y, z)
  o.receiveShadow = true
  o.castShadow = false
  o.rotation.x = -Math.PI / 2
  p.add(o)
  return o
}
// Batch only the opaque, plain enamel pieces in each independent moving part.
const batched = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 })
export function bake(p: T.Object3D) {
  const parts: T.BufferGeometry[] = [], objects: T.Mesh[] = []
  p.updateWorldMatrix(true, true)
  const inv = p.matrixWorld.clone().invert()
  p.traverse((o) => {
    if (
      !(o instanceof T.Mesh) ||
      !(o.material instanceof T.MeshStandardMaterial) ||
      o.material.map ||
      o.material.transparent ||
      o.material.vertexColors
    ) {
      return
    }
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()
    g.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, o.matrixWorld))
    g.deleteAttribute('uv')
    const n = g.getAttribute('position').count
    const colors = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) o.material.color.toArray(colors, i * 3)
    g.setAttribute('color', new T.BufferAttribute(colors, 3))
    parts.push(g)
    objects.push(o)
  })
  if (!parts.length) return
  const all = mergeGeometries(parts)
  objects.forEach((o) => {
    o.removeFromParent()
    o.geometry.dispose()
  })
  parts.forEach((g) => g.dispose())
  mesh(p, all, batched, 0, 0, 0)
}
export const cream = 0xffedc4, brass = 0xe99744, teal = 0x269b94, ink = 0x193753, wood = 0xbe6639, leaf = 0x529568
export function plant(p: T.Object3D, x: number, y: number, z: number, s = 1) {
  const g = group(p, x, y, z)
  g.scale.setScalar(s)
  cyl(g, 0xbb6338, 0, 0.077, 0, 0.071, 0.154, 0.102)
  cyl(g, 0xe7974b, 0, 0.143, 0, 0.112, 0.033)
  cyl(g, 0x613e33, 0, 0.16, 0, 0.101, 0.012)
  for (let i = 0; i < 19; i++) {
    const a = i * 2.4, r = 0.18 + 0.063 * Math.cos(3 * i)
    const m = group(g, 0, 0.156, 0)
    m.rotation.y = a
    orb(
      m,
      [0x226952, 0x559942, 0x92bb4e, 0x32875a][i % 4]!,
      r * 0.44,
      0.06 + 0.059 * Math.cos(i * 13),
      0,
      r * 0.58,
      0.024,
      0.05,
    ).rotation.z = 0.43 + 0.39 * Math.cos(i * 13)
  }
  return g
}
