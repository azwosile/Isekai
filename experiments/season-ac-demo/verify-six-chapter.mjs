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
  if (shotDir) await page.screenshot({ path: join(shotDir, name), timeout: 120000, animations: 'disabled' })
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

  await page.evaluate(() => window.seasonDemo.enter2DNow())
  await page.waitForFunction(() => window.seasonDemo.getMode() === '2d', null, { timeout: 30000 })
  await page.waitForTimeout(350)
  await page.click('#quickUnlockBtn')
  await page.waitForTimeout(350)
  const start = await page.evaluate(() => window.seasonDemo.get2DState())
  assert.equal(start.section, 0)
  assert.equal(start.roomId, '1-1')
  assert.equal(start.acUnlocked, true)
  assert.notEqual(start.onSlabId, null)
  assert.equal(start.hasAirJumpProp, false, 'strict no-double-jump state contract')
  assert.equal(start.nearTerminal, false)
  await screenshot(page, 'six-chapter-2d-start.png')
  console.log('2D start:', JSON.stringify({ x: start.x, y: start.y, season: start.season, leaves: start.leaves }))

  const rooms = await page.evaluate(() => window.seasonDemo.getRooms())
  assert.equal(rooms.length, 12, 'the single route must consist of twelve rooms')
  assert.deepEqual(
    rooms.map((room) => room.id),
    ['1-1', '1-2', '2-1', '2-2', '3-1', '3-2', '4-1', '4-2', '5-1', '5-2', '6-1', '6-2'],
  )
  assert.equal(rooms.filter((room) => room.portal).length, 11, 'all eleven normal rooms share a portal exit')
  assert.equal(rooms.at(-1).portal, null, 'the final room keeps its top printer terminal instead of a portal')
  for (const room of rooms.filter((room) => room.portal)) {
    assert.ok(room.portal.r > 0)
    assert.ok(room.portal.x - room.portal.r >= room.originX && room.portal.x + room.portal.r <= room.originX + room.width)
  }
  for (let index = 0; index < rooms.length; index++) {
    await page.evaluate((roomIndex) => window.seasonDemo.enterRoomNow(roomIndex), index)
    await page.waitForTimeout(220)
    const state = await page.evaluate(() => window.seasonDemo.get2DState())
    const room = rooms[index]
    assert.equal(state.roomIndex, index)
    assert.equal(state.roomId, room.id)
    assert.equal(state.roomCount, rooms.length)
    assert.equal(state.section, Math.min(5, room.chapter), `${room.id} chapter section`)
    assert.notEqual(state.onSlabId, null, `${room.id} must land on its entry slab`)
    assert.equal(state.season, room.entrySeason, `${room.id} entry season`)
    assert.ok(state.leaves >= 0 && state.leaves <= 6)
    console.log(`${room.id} · ${room.title}:`, JSON.stringify({ x: state.x, y: state.y, slab: state.onSlabId, season: state.season }))
    await screenshot(page, `six-chapter-2d-${room.id}.png`)
  }

  const terminal = rooms.at(-1).terminal
  assert.ok(terminal, 'the final room must expose its top terminal')
  await page.evaluate(([x, y]) => window.seasonDemo.place2D(x, y, 'winter'), [terminal.x, terminal.y])
  await page.waitForTimeout(220)
  const finalState = await page.evaluate(() => window.seasonDemo.get2DState())
  assert.equal(finalState.roomId, '6-2')
  assert.notEqual(finalState.onSlabId, null)
  // This is a visual smoke: the terminal is drawn on the top slab. The authored
  // required-season/bell gate means a debug placement alone must NOT make it interactive.
  assert.equal(finalState.nearTerminal, false, 'debug placement must not bypass the room requirement gate')
  await screenshot(page, 'six-chapter-2d-terminal.png')
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.waitForTimeout(250)
  await screenshot(page, 'six-chapter-2d-1280x720-terminal.png')
  assert.equal(await page.evaluate(() => window.seasonDemo.get2DState().roomId), '6-2')
  assert.deepEqual(errors, [], `standalone console/page errors: ${errors.join('\n')}`)
  console.log(`Standalone six-chapter smoke passed: ${html}`)
  console.log(`Ready ${await page.evaluate(() => window.seasonDemo.getReadyMs())} ms; 0 console/page errors`)
} finally {
  await browser.close()
}
