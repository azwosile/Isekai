import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Mesh, MeshBasicMaterial } from 'three'
import { BRASS, DEEP, GUIDE, LIP, STONE, TEAL } from '../../../experiments/modern-room/roomLight.ts'
import { ARCHIVE } from '../../world3d/tabletop-anchors.ts'
import { buildEraser, furniture } from './archive-props.ts'

test('archive geometry indexes the room palette with finite tones', () => {
  const paint = new MeshBasicMaterial()
  const { group } = buildEraser(paint)
  const slots = new Set<number>()
  for (const root of [group, furniture(paint)]) {
    root.traverse(node => {
      if (!(node instanceof Mesh) || node.material !== paint) return
      const finish = node.geometry.getAttribute('finish')
      assert.equal(finish.count, node.geometry.getAttribute('position').count)
      for (let i = 0; i < finish.count; i++) {
        const slot = finish.getX(i)
        assert.ok(Number.isInteger(slot) && slot >= STONE && slot <= DEEP, `invalid room palette index ${slot}`)
        assert.ok(Number.isFinite(finish.getY(i)))
        if (root === group) slots.add(slot)
      }
    })
  }
  assert.deepEqual(slots, new Set([LIP, TEAL, BRASS, GUIDE]))
})

test('eraser rests on the desk and its tilted tip touches the photo throughout a stroke', () => {
  const { group, restOn } = buildEraser(new MeshBasicMaterial())
  const bounds = new Box3()
  assert.ok(Math.abs(bounds.setFromObject(group, true).min.y - ARCHIVE.top) < 1e-6)
  const photoY = 0.8615
  for (const pitch of [-0.16, 0, 0.16]) {
    for (const tilt of [-0.52, -0.34, -0.16]) {
      group.rotation.set(pitch, -0.35, tilt)
      restOn(photoY)
      const gap = bounds.setFromObject(group, true).min.y - photoY
      // Rounded corners are tessellated, so a vertex may sit slightly above the tangent.
      assert.ok(gap >= -1e-6 && gap < 0.0002, `tip gap ${gap} at pitch ${pitch}, tilt ${tilt}`)
    }
  }
})

test('magnet rail base reaches the desk without changing its docking height', () => {
  const { geometry } = furniture(new MeshBasicMaterial())
  const positions = geometry.getAttribute('position')
  const finish = geometry.getAttribute('finish')
  let bottom = Infinity, top = -Infinity
  for (let i = 0; i < positions.count; i++) {
    if (finish.getX(i) !== GUIDE || Math.abs(positions.getZ(i) - ARCHIVE.rail.slot_b.z) > 0.08) continue
    bottom = Math.min(bottom, positions.getY(i))
    top = Math.max(top, positions.getY(i))
  }
  assert.ok(Math.abs(bottom - ARCHIVE.top) < 1e-6)
  assert.ok(Math.abs(top - 0.869) < 1e-6)
})
