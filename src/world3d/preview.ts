import * as T from 'three'
import type { DimensionAdapter } from '../bridge/runtime.ts'

export function mount(canvas: HTMLCanvasElement): DimensionAdapter {
  const gl = new T.WebGLRenderer({ canvas, antialias: true })
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(40, 1, 0.1, 165)
  scene.fog = new T.FogExp2(0x8296da, 0.029)
  const sky = new T.Mesh(
    new T.SphereGeometry(125, 40, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 pos;void main(){pos=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 pos;void main(){
      float h=normalize(pos).y;
      vec3 sky=mix(vec3(.70,.75,.97),vec3(.23,.31,.64),smoothstep(-.3,.05,h));
      sky=mix(sky,vec3(.046,.05,.21),smoothstep(-.04,.26,h));
      gl_FragColor=vec4(sky,1.);
    }`,
    }),
  )
  scene.add(sky)
  const sun = new T.DirectionalLight(0xffd6d7, 3.1)
  sun.position.set(-5, 8, 3)
  scene.add(sun, new T.HemisphereLight(0xc6f8ff, 0x955aa3, 1.64))
  const box = new T.BoxGeometry(),
    cone = new T.ConeGeometry(1, 1, 7),
    crystal = new T.OctahedronGeometry()
  const toon = (color: number) => new T.MeshToonMaterial({ color })
  const ink = toon(0x211e45),
    stone = toon(0x514477),
    red = toon(0xe54338),
    pine = toon(0x124963)
  const gold = new T.MeshBasicMaterial({ color: 0xffcb79 }),
    ice = new T.MeshBasicMaterial({ color: 0x7ffff7 })
  const moonMat = new T.MeshBasicMaterial({ color: 0xfff9dc, fog: false })
  function mesh(
    geo: T.BufferGeometry,
    mat: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    const obj = new T.Mesh(geo, mat)
    obj.scale.set(w, h, d)
    obj.position.set(x, y, z)
    scene.add(obj)
    return obj
  }
  mesh(new T.SphereGeometry(1, 48, 32), moonMat, -18, 9, -60, 6, 6, 6)
  let seed = 25
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  function tree(x: number, y: number, z: number, h: number) {
    mesh(box, ink, x, y + h * 0.25, z, 0.16, h * 0.5, 0.16)
    for (let j = 0; j < 3; j++) {
      const r = h * (0.26 - j * 0.055)
      mesh(cone, pine, x, y + h * (0.4 + j * 0.22), z, r, h * 0.52, r)
    }
  }
  for (let i = 0; i < 48; i++) {
    const x = (i % 2 ? 1 : -1) * (7 + random() * 36),
      y = random() * 11 - 8,
      z = -7 - random() * 34
    const r = 1 + random() * 6
    mesh(cone, stone, x, y - r * 1.4, z, r, r * 2.8, r).rotation.x = Math.PI
    tree(x, y, z, 2 + random() * 5)
  }
  mesh(cone, ink, 0, -4, 0, 6.7, 8, 6.7).rotation.x = Math.PI
  mesh(new T.CylinderGeometry(6.7, 6.45, 0.4, 7), stone, 0, 0, 0, 1, 1, 1)
  for (let i = 0; i < 13; i++) {
    const y = 0.29 - Math.max(0, i - 6) * 0.15
    mesh(box, ink, 0, y - 0.15, i * 0.87, 5.4, 0.36, 0.86)
    mesh(box, stone, 0, y, i * 0.87, 4.2, 0.18, 0.8)
    for (const sign of [-1, 1]) mesh(box, gold, sign * 1.95, y + 0.095, i * 0.87, 0.022, 0.01, 0.75)
  }
  for (const side of [-1, 1]) {
    const x = side * 2.42
    mesh(box, red, x, 3, 0, 0.38, 6, 0.4).rotation.z = side * 0.053
    mesh(box, ink, x * 1.055, 0.66, 0, 0.58, 1, 0.63)
    mesh(box, gold, x * 1.05, 1.15, 0, 0.57, 0.08, 0.61)
    mesh(box, ink, side * 3.48, 6.42, 0, 1.43, 0.37, 1.2).rotation.z = side * 0.21
    tree(side * 4.7, 0.18, -2, 4 + random() * 2)
    for (let j = 0; j < 4; j++) {
      const z = j * 2.65 + 1,
        y = -Math.max(0, j - 1.6) * 0.45
      mesh(box, ink, x, y + 0.6, z, 0.26, 2, 0.26)
      mesh(box, gold, x, y + 1.65, z, 0.53, 0.76, 0.53)
      mesh(box, ink, x, y + 2.07, z, 0.9, 0.12, 0.9)
      mesh(cone, ink, x, y + 2.28, z, 0.61, 0.44, 0.61)
    }
  }
  mesh(box, red, 0, 4.59, 0, 7, 0.29, 0.35)
  mesh(box, red, 0, 5.88, 0, 7.15, 0.56, 0.54)
  mesh(box, ink, 0, 6.28, 0, 5.8, 0.4, 1.2)
  mesh(box, ink, 0, 5.13, 0.2, 0.55, 1.12, 0.27)
  mesh(box, gold, 0, 5.16, 0.36, 0.22, 0.55, 0.03)
  const gem = mesh(crystal, ice, 0, 2.5, 0.05, 0.52, 0.98, 0.52)
  const halo = mesh(new T.TorusGeometry(1.35, 0.025, 8, 72), ice, 0, 2.5, 0, 1, 1, 1)
  // Trees, islands, lanterns and steps reuse a handful of meshes.
  const batches = new Map<string, T.Mesh[]>()
  for (const obj of scene.children) {
    if (!(obj instanceof T.Mesh) || (obj.geometry !== box && obj.geometry !== cone)) continue
    const key = obj.geometry.uuid + obj.material.uuid
    const group = batches.get(key) ?? []
    group.push(obj)
    batches.set(key, group)
  }
  for (const group of batches.values()) {
    const sample = group[0]!
    const batch = new T.InstancedMesh(sample.geometry, sample.material, group.length)
    group.forEach((obj, index) => {
      obj.updateMatrix()
      batch.setMatrixAt(index, obj.matrix)
      scene.remove(obj)
    })
    scene.add(batch)
  }
  const flecks = new T.BufferGeometry()
  const stars = Array.from({ length: 2100 }, (_, i) => (random() - 0.5) * [65, 25, 48][i % 3]!)
  flecks.setAttribute('position', new T.Float32BufferAttribute(stars, 3))
  const motes = new T.Points(flecks, new T.PointsMaterial({ color: 0xb5ffff, size: 0.065 }))
  scene.add(motes)
  let t = 0,
    yaw = 0
  return {
    resize({ width, height, dpr }) {
      gl.setPixelRatio(dpr)
      gl.setSize(width, height, false)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
    },
    update({ dt, pointer }) {
      t += dt
      yaw += (pointer.x * 0.36 - yaw) * (1 - Math.exp(-dt * 4))
      const angle = 0.18 + Math.sin(t * 0.25) * 0.115 + yaw
      const radius = Math.max(17, 12 / camera.aspect)
      camera.position.set(
        Math.sin(angle) * radius,
        5.4 + Math.sin(t * 0.45) * 0.3,
        Math.cos(angle) * radius,
      )
      camera.lookAt(0, 2.8, 0)
      gem.rotation.y = t
      gem.position.y = 2.55 + 0.18 * Math.sin(t * 2)
      halo.rotation.y = 0.35 * Math.sin(t)
      motes.rotation.y = t * 0.025
      gl.render(scene, camera)
    },
    dispose() {
      const resources = new Set<T.BufferGeometry | T.Material>()
      scene.traverse((o) => {
        if (o instanceof T.InstancedMesh) o.dispose()
        if (o instanceof T.Mesh || o instanceof T.Points) {
          resources.add(o.geometry)
          for (const m of [o.material].flat()) resources.add(m)
        }
      })
      for (const resource of resources) resource.dispose()
      gl.dispose()
    },
  }
}
