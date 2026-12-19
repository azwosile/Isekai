import * as T from 'three'
import { group, v, box, orb, cyl, rim, basic, mesh, art, contact, bake, cream, brass, ink } from './workshop.ts'
import { flash, feed, fall, land, smooth, clamp, lerp, star } from './paper.ts'

export const matTop = 0.837
const { cos, sin, PI } = Math
const navy = 0x132537, silver = 0xc7bd9f, ivory = 0xffedce, red = 0xea4527
export const roll = 0.13
export const filmWidth = 0.177, filmHeight = (filmWidth * 9) / 16
export const knockTimes = [7.13, 7.59, 8.12]
export function knock(t: number) {
  return knockTimes.reduce((a, at) => a + Math.exp(-(((t - at) / 0.062) ** 2)), 0)
}
function model(g: T.Group) {
  const black = 0x131928, clay = 0xdd4827
  // A compact rounded body fits Sylvia's hands.
  box(g, navy, 0, 0, 0, 0.218, 0.158, 0.082, 0.024)
  box(g, ivory, 0, 0.021, 0.014, 0.214, 0.119, 0.068, 0.02)
  box(g, 0xc89c67, 0, -0.044, 0.018, 0.213, 0.01, 0.063, 0.004)
  box(g, 0x1a3647, 0, -0.065, 0.005, 0.209, 0.045, 0.088, 0.013)
  box(g, 0x305064, 0, -0.073, 0.05, 0.198, 0.011, 0.008, 0.004)
  box(g, ink, 0, 0.078, 0.004, 0.194, 0.01, 0.033, 0.005)
  // Shallow side grips give the thumb a real landing surface and leave clearance for curled fingers.
  box(g, 0x1a3647, -0.101, -0.004, 0.006, 0.018, 0.091, 0.058, 0.008)
  box(g, 0x1a3647, 0.101, -0.004, 0.006, 0.018, 0.091, 0.058, 0.008)
  box(g, 0xc89c67, -0.106, 0.015, 0.014, 0.006, 0.07, 0.05, 0.003)
  box(g, 0xc89c67, 0.106, 0.015, 0.014, 0.006, 0.07, 0.05, 0.003)
  box(g, black, 0, 0.091, 0.005, 0.191, 0.004, 0.009, 0.0015)
  for (let i = 0; i < 5; i++) {
    const hue = [0xd73831, 0xfe7a31, 0xffbf3d, 0x3a9c78, 0x367eaa][i]!
    box(g, hue, 0.043 + 0.007 * i, -0.004, 0.052, 0.007, 0.096, 0.002)
    box(g, hue, 0.043 + 0.007 * i, -0.063, 0.053, 0.007, 0.038, 0.002)
  }
  for (const [r, z, d, c] of [
    [0.052, 0.052, 0.013, navy],
    [0.049, 0.059, 0.009, 0xd1cdb8],
    [0.047, 0.064, 0.009, 0x374f61],
    [0.045, 0.073, 0.018, navy],
    [0.041, 0.083, 0.004, silver],
    [0.039, 0.087, 0.006, 0x141c2c],
    [0.03, 0.09, 0.008, 0x396078],
    [0.026, 0.095, 0.004, 0x102338],
    [0.021, 0.098, 0.003, 0x14263b],
  ] as const) {
    cyl(g, c, -0.009, -0.004, z, r, d, r, 64).rotation.x = PI / 2
  }
  for (let j = 0; j < 48; j++) {
    const a = (2 * PI * j) / 48
    box(g, 0x345060, -0.009 + 0.049 * cos(a), -0.004 + 0.049 * sin(a), 0.074, 0.0018, 0.003, 0.017).rotation.z = a
  }
  orb(g, basic(0x244c64), -0.009, -0.004, 0.098, 0.023, 0.023, 0.007)
  orb(g, basic(0x102236), -0.01, -0.004, 0.101, 0.016, 0.015, 0.007)
  orb(g, basic(0x97edf3), -0.019, 0.006, 0.106, 0.0068, 0.0046, 0.0018).rotation.z = 0.66
  orb(g, basic(0x74b5d5), 0.002, -0.016, 0.105, 0.0032, 0.0021, 0.001)
  rim(g, brass, -0.009, -0.004, 0.091, 0.036, 0.0009)
  box(g, navy, -0.081, 0.051, 0.052, 0.049, 0.038, 0.017, 0.005)
  box(g, 0x467086, -0.081, 0.051, 0.061, 0.039, 0.024, 0.009, 0.004)
  box(g, 0x172636, -0.081, 0.051, 0.066, 0.027, 0.016, 0.003, 0.002)
  box(g, navy, 0.066, 0.056, 0.052, 0.075, 0.033, 0.012, 0.007)
  box(g, 0xffffed, 0.066, 0.056, 0.06, 0.066, 0.024, 0.006, 0.002)
  for (let j = 0; j < 15; j++) box(g, 0xe3c69c, 0.036 + j * 0.0041, 0.056, 0.064, 0.001, 0.021, 0.002)
  for (const [y, r, z, c] of [
    [-0.012, 0.024, 0.051, navy],
    [-0.012, 0.022, 0.056, ivory],
    [-0.012, 0.019, 0.06, clay],
    [-0.012, 0.016, 0.063, red],
  ] as const) {
    cyl(g, c, -0.085, y, z, r, 0.009).rotation.x = PI / 2
  }
  cyl(g, navy, 0.091, 0.015, 0.053, 0.009, 0.013).rotation.x = PI / 2
  cyl(g, 0x85c5bd, 0.091, 0.015, 0.06, 0.005, 0.002).rotation.x = PI / 2
  for (let j = 0; j < 6; j++) box(g, 0x9c7041, 0.089 + j * 0.003, -0.022, 0.051, 0.0011, 0.028, 0.002)
  art(
    g,
    -0.07,
    -0.064,
    0.055,
    0.069,
    0.013,
    (c) => {
      c.font = '900 530px Georgia'
      c.textAlign = 'center'
      c.fillStyle = '#ffdf9d'
      c.fillText('TIDE  01', 384, 568, 749)
    },
    false,
  ).rotation.z = PI
  box(g, 0x2e4955, 0, 0, -0.045, 0.188, 0.131, 0.009, 0.006)
  box(g, 0x192733, 0, 0, -0.052, 0.146, 0.083, 0.005, 0.003)
  box(g, 0x4b6970, 0, 0, -0.055, 0.131, 0.072, 0.003, 0.003)
  box(g, cream, -0.078, 0.059, -0.05, 0.043, 0.032, 0.014, 0.003)
  box(g, navy, -0.078, 0.059, -0.058, 0.032, 0.022, 0.004)
  for (let j = 0; j < 5; j++) box(g, 0x576875, 0.088, -0.051 + 0.019 * j, -0.051, 0.014, 0.008, 0.006)
  bake(g)
}
export function instant(scene: T.Object3D, materials: T.ShaderMaterial[]) {
  const camera = group(scene)
  model(camera)
  const redLight = basic(0xff3923)
  orb(camera, redLight, 0.089, 0.055, -0.055, 0.004)

  const cards = materials.map((mat, i) => {
    const sheet = group(scene)
    box(sheet, 0xfff2d9, 0, 0, 0, 0.17693, 0.135, 0.00158, 0.00044)
    const picture = mesh(sheet, new T.PlaneGeometry(filmWidth, filmHeight), mat, 0, 0.009, 0.00102)
    picture.castShadow = false
    picture.receiveShadow = false
    art(
      sheet,
      0,
      -0.054,
      0.00094,
      0.156,
      0.0158,
      (c) => {
        c.fillStyle = '#675142'
        c.font = 'italic 500px Georgia'
        c.fillText(['Sylvia', 'Four Seasons', 'Frostlight', 'Petal Tide'][i]!, 0, 552, 351)
        c.font = 'bold 361px Consolas'
        c.fillText('No. 0' + (i + 1), 602, 526, 161)
        star(c, 538, 369, 19, '#ba8031', 7)
        c.fillStyle = '#bd9753'
        c.fillRect(403, 365, 91, 9)
      },
      false,
    )
    const ao = contact(scene, 0, matTop + 0.00029, 0, 0.303, 0.198, 0.45)
    return { sheet, picture, ao }
  })
  const cameraAO = contact(scene, 0, matTop + 0.00022, 0, 0.414, 0.343)
  const at = v(-0.02, matTop + 0.059, 0.387)
  const seam = 0.0, z = 0.694
  const center = v(seam, matTop + 0.00202, z - 0.009)
  const shots = [feed, 8.39, 9.135, 9.87]
  function pose(t: number, unfold: number) {
    const lift = smooth(0.724, 1.921, t)
    const lean = sin(PI * smooth(0.724, 2.005, t))
    const rep = smooth(1.63, 2.578, t)
    camera.position.set(
      lerp(-0.008, -0.036, lift) + lean * 0.016,
      lerp(matTop + 0.059, 1.422, lift) + 0.026 * rep,
      lerp(0.303, 0.364, lift) + 0.022 * lean,
    )
    const drop = clamp((t - flash - 0.095) / 0.444)
    const impact = flash + 0.539
    const bounce = (n: number) => 4 * clamp(n) * (1 - clamp(n))
    const hop = bounce((t - impact) / 0.176) * 0.029 + bounce((t - impact - 0.176) / 0.092) * 0.007
    camera.position.x = lerp(camera.position.x, at.x, drop)
    camera.position.z = lerp(camera.position.z, at.z, drop)
    camera.position.y = lerp(camera.position.y, at.y, drop * drop) + hop
    camera.rotation.set(
      lerp(lerp(-PI / 2, -0.059, lift), -PI / 2, drop) + hop * 3.7,
      lerp(lerp(-PI + 0.07, -PI - 0.13, lift), -PI + roll, drop),
      -0.095 * rep * (1 - drop) + hop * 1.711,
      'YXZ',
    )
    cameraAO.position.x = camera.position.x
    cameraAO.position.z = camera.position.z
    cameraAO.material.opacity = 0.77 * (1 - 0.905 * lift * (1 - drop))
    redLight.color.setHex(t < flash && sin(t * 24) > 0 ? 0xff2711 : 0x56241c)

    const tap = knock(t)
    for (let i = 0; i < 4; i++) {
      const { sheet, ao } = cards[i]!
      const dt = t - shots[i]!
      const eject = clamp(dt / (i === 0 ? 1.658 : 0.41))
      const travel = smooth(0, 1, eject)
      const flight = clamp(i === 0 ? (t - fall) / (land - fall) : (dt - 0.41) / 0.54)
      const touchdown = clamp((i === 0 ? t - land : dt - 0.95) / 0.237)
      const flutter = sin(PI * flight), skitter = sin(PI * touchdown)
      const d = 0.024 + 0.13 * travel
      const f = flight * (1.66 - 0.66 * flight)
      const align = smooth(10.86, 11.55, t)
      let destX = seam + (i - 0.5) * filmWidth, destZ = z
      let angle = 0
      if (i < 2) {
        const s = i === 0 ? -1 : 1
        angle = s * 0.057 * (1 - align)
        destX += s * 0.005 * (1 - align)
        destZ -= s * 0.008 * (1 - align)
      } else if (unfold === 0) {
        const s = i === 2 ? 1 : -1
        destX = at.x + s * 0.224
        destZ = 0.466 - 0.018 * s
        angle = i === 2 ? -0.237 : 0.29
      }
      const x = lerp(at.x + d * sin(roll), destX - 0.009 * (i % 2 ? 1 : -1) * (1 - touchdown) ** 3, f)
      const zz = lerp(at.z + d * cos(roll), destZ - 0.011 * (1 - touchdown) ** 3, f) + (i > 1 ? 0.036 : 0) * flutter
      const ht =
        lerp(0.064, 0.001, flight ** 2) +
        flutter * (i === 0 ? 0.008 : 0.031) +
        skitter * 0.005 +
        sin(PI * eject) * 0.006 +
        (i === 0 ? 0.003 * tap : 0)
      sheet.visible = ao.visible = dt > 0.009
      sheet.position.set(x, matTop + ht, zz)
      sheet.rotation.set(
        -PI / 2 + 0.06 * sin(eject * PI) + (i === 0 ? tap * 0.067 : 0) - 0.25 * flutter + 0.047 * skitter,
        lerp(roll, angle, f) + flutter * (i % 2 ? 0.184 : -0.127),
        flutter * (i % 2 ? -0.176 : 0.228),
        'YXZ',
      )
      ao.position.set(x, matTop + 0.00027, zz)
      ao.rotation.set(-PI / 2, angle, 0, 'YXZ')
      ao.material.opacity = (0.22 + 0.5 * flight) * travel
      sheet.updateWorldMatrix(true, true)
    }
    camera.updateWorldMatrix(true, true)
    return {
      camera,
      camQuat: camera.quaternion.clone(),
      print: cards[0]!.picture.getWorldPosition(v()),
      grip: camera.localToWorld(v(0.109, -0.004, 0.006)),
      gripOther: camera.localToWorld(v(-0.109, -0.004, 0.006)),
      lift,
    }
  }
  return { camera, cards, pose, center }
}
