import assert from 'node:assert/strict'
import { existsSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'

// Smoke test for the shipped six-chapter standalone build. This deliberately tests the offline
// artifact (file://) rather than a dev server, and does not pretend to replay the full game story.
const here = dirname(fileURLToPath(import.meta.url))
const html = resolve(process.env.HTML_PATH ?? join(here, '../../public/demos/season-ac-demo.html'))
assert.ok(existsSync(html), `Missing offline HTML: ${html}`)
const shotDir = process.env.SHOT_DIR ? resolve(process.env.SHOT_DIR) : null
if (shotDir) mkdirSync(shotDir, { recursive: true })
const screenshot = async (page, name) => {
  if (shotDir) await page.screenshot({ path: join(shotDir, name) })
}

const browserCandidates = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
].filter(Boolean)
const executablePath = browserCandidates.find((candidate) => existsSync(candidate))
assert.ok(executablePath, 'Chrome/Edge not found; set CHROME_PATH to a Chromium executable')
const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 })
  const errors = []
  page.on('pageerror', (error) => errors.push(`PAGE: ${String(error)}`))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`CONSOLE: ${message.text()}`)
  })
  const response = await page.goto(pathToFileURL(html).href, { waitUntil: 'load', timeout: 120000 })
  assert.ok(response === null || response.status() === 200, 'file:// standalone failed to load')
  await page.waitForFunction(() => Boolean(window.seasonDemo), null, { timeout: 120000 })
  assert.equal(await page.evaluate(() => window.seasonDemo.getMode()), '3d')
  await screenshot(page, 'six-chapter-3d.png')

  await page.evaluate(() => window.seasonDemo.enter2DNow())
  await page.waitForFunction(() => window.seasonDemo.getMode() === '2d', null, { timeout: 30000 })
  await page.waitForTimeout(350)
  const start = await page.evaluate(() => window.seasonDemo.get2DState())
  assert.equal(start.section, 0)
  assert.equal(start.onSlabId, 0)
  assert.equal(start.hasAirJumpProp, false, 'strict no-double-jump state contract')
  assert.equal(start.nearTerminal, false)
  await screenshot(page, 'six-chapter-2d-start.png')
  console.log('2D start:', JSON.stringify({ x: start.x, y: start.y, season: start.season, leaves: start.leaves }))

  const probes = [
    [2040, 300, 'autumn', 1, 'ch2'],
    [4700, 300, 'winter', 2, 'ch3'],
    [7240, 300, 'spring', 3, 'ch4'],
    [9330, 500, 'winter', 4, 'ch5'],
    [11680, 300, 'spring', 5, 'ch6'],
    [15850, 300, 'winter', 6, 'terminal'],
  ]
  for (const [x, y, season, section, name] of probes) {
    await page.evaluate(([px, py, ps]) => window.seasonDemo.place2D(px, py, ps), [x, y, season])
    await page.waitForTimeout(160)
    const state = await page.evaluate(() => window.seasonDemo.get2DState())
    assert.equal(state.section, section, `${name} section from place2D`)
    assert.equal(state.onSlabId !== null, true, `${name} must land on a slab`)
    assert.equal(state.nearTerminal, section === 6, `${name} printer proximity`)
    assert.ok(state.leaves >= 0 && state.leaves <= 6)
    console.log(`${name}:`, JSON.stringify({ x: state.x, y: state.y, slab: state.onSlabId, season: state.season, leaves: state.leaves }))
    await screenshot(page, `six-chapter-2d-${name}.png`)
  }

  await page.setViewportSize({ width: 1280, height: 720 })
  await page.waitForTimeout(250)
  await screenshot(page, 'six-chapter-2d-1280x720-terminal.png')
  assert.equal(await page.evaluate(() => window.seasonDemo.get2DState().nearTerminal), true)
  assert.deepEqual(errors, [], `standalone console/page errors: ${errors.join('\n')}`)
  console.log(`Standalone six-chapter smoke passed: ${html}`)
  console.log(`Ready ${await page.evaluate(() => window.seasonDemo.getReadyMs())} ms; 0 console/page errors`)
} finally {
  await browser.close()
}
