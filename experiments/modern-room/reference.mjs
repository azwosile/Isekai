// Export the same display-RGB inputs as the material and capture the procedural scene.
// Run after "npm run build". No external models or background images are needed.
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import * as T from 'three'
import * as paint from './light.ts'

const dir = 'dist/reference'
mkdirSync(dir, { recursive: true })
const slots = Object.entries(paint)
  .filter(([, value]) => Number.isInteger(value))
  .sort((a, b) => a[1] - b[1])
assert.deepEqual(slots.map(([, index]) => index), Array.from({ length: 16 }, (_, i) => i))
const hex = v => '#' + v.toArray().map(n => Math.round(n * 255).toString(16).padStart(2, '0')).join('')
// lighting() only accesses renderer.info during construction. No GPU draw is needed to read its uniforms.
const scene = new T.Scene()
const light = paint.lighting({ info: {} }, scene)
const themes = paint.banks.map(({ name, paint: pairs }, index) => {
  light.set(index)
  const u = light.paint.uniforms
  const colors = Object.fromEntries(slots.map(([slot, i]) => {
    const dark = hex(u.darks.value[i])
    const lit = hex(u.lights.value[i])
    assert.equal(dark.slice(1) + ' ' + lit.slice(1), pairs[i])
    return [slot, { dark, lit }]
  }))
  return { index, name, moon: u.moon.value, key: hex(u.keyColor.value), fill: hex(u.fillColor.value),
    sky: u.sky.value.map(hex), colors }
})
assert.equal(themes.length, 4)
writeFileSync(dir + '/palettes.json', JSON.stringify({
  colorSpace: 'display RGB, #RRGGBB, channels divided by 255',
  skyOrder: ['zenith', 'horizon', 'highlight', 'deepWater', 'shallowWater'],
  slotOrder: slots.map(([slot]) => slot),
  themes,
}, null, 2) + '\n')
light.dispose()
light.paint.dispose()
scene.traverse(obj => {
  if (obj.isMesh) {
    obj.material.dispose()
    obj.geometry.dispose()
  }
})

const frames = [
  ['celadon', 'p=0&empty'],
  ['amber', 'p=1&empty'],
  ['moon', 'p=2&empty'],
  ['rose', 'p=3&empty'],
  ['base', 'p=0&empty&flat'],
  ['high', 'p=0&empty&sun=42'],
  ['scale', 'p=0'],
  ['wide', 'p=0&empty&view=1'],
]
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.context().setOffline(true)
  for (const [name, query] of frames) {
    await page.goto(pathToFileURL('dist/Arcade.html').href + '?clean&still&' + query)
    await page.waitForSelector('canvas[data-state]', { timeout: 15000 })
    const state = (await page.locator('canvas').getAttribute('data-state')).split(',').map(Number)
    const params = new URLSearchParams(query)
    assert.equal(state[0], Number(params.get('view') ?? 0))
    assert.equal(state[1], Number(params.get('p')))
    assert.equal(state[2], Number(!params.has('empty')))
    assert.equal(state[7], Number(!params.has('flat')))
    assert.equal(state[8], Number(params.get('sun') ?? 13))
    await page.screenshot({ path: dir + '/' + name + '.png' })
  }
  assert.deepEqual(errors, [])
  console.log('Exported 4 palettes, 16 material slots and 8 reference frames to ' + dir)
} finally {
  await browser.close()
}
