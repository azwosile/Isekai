import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { mkdirSync, statSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, resolve, extname } from 'node:path'
import assert from 'node:assert/strict'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')

const HERE = dirname(fileURLToPath(import.meta.url))
const HTML_PATH = process.env.HTML_PATH
  ? resolve(process.env.HTML_PATH)
  : resolve(HERE, '../../public/demos/print-transition-demo.html')
const SHOT_DIR = process.env.SHOT_DIR
  ? resolve(process.env.SHOT_DIR)
  : resolve(HERE, 'dist/shots')
mkdirSync(SHOT_DIR, { recursive: true })

const sizeBytes = statSync(HTML_PATH).size
const sizeMB = Number((sizeBytes / 1024 / 1024).toFixed(2))
console.log(`Bundle size: ${sizeMB} MB (${sizeBytes} bytes)`)
assert.ok(sizeMB <= 12, `Bundle ${sizeMB} MB exceeds 12 MB`)

const browser = await chromium.launch({
  channel: 'chrome',
  args: [
    '--enable-gpu',
    '--force-high-performance-gpu',
    '--use-angle=d3d11',
    '--enable-features=WebGLHighPerformancePowerPreference',
  ],
})

const errors = []
const remoteRequests = []

function checkNoHudOverlap(page, label) {
  return page.evaluate((lbl) => {
    const ids = ['stateBadge', 'btnPlay', 'btnReset', 'scrubber', 'phaseLabel', 'btnSky', 'btnPalette', 'btnMute', 'btnHide']
    const rects = {}
    for (const id of ids) {
      const el = document.getElementById(id)
      if (!el) continue
      const r = el.getBoundingClientRect()
      if (r.width > 0 && r.height > 0) rects[id] = r
    }
    const header = document.querySelector('.header-card')?.getBoundingClientRect()
    const tools = document.querySelector('.top-tools')?.getBoundingClientRect()
    const dock = document.querySelector('.dock')?.getBoundingClientRect()
    const prompt = document.getElementById('promptPill')
    const pRect = prompt && !prompt.hidden ? prompt.getBoundingClientRect() : null

    const overlap = (a, b) => {
      if (!a || !b) return 0
      const ox = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left))
      const oy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
      return ox * oy
    }
    const issues = []
    if (overlap(header, tools) > 0) issues.push(`header overlaps tools`)
    if (overlap(pRect, dock) > 0) issues.push(`prompt overlaps dock`)
    if (overlap(pRect, header) > 0) issues.push(`prompt overlaps header`)
    if (dock && dock.bottom > window.innerHeight + 1) issues.push(`dock clips bottom`)
    if (tools && tools.right > window.innerWidth + 1) issues.push(`tools clips right`)
    return { label: lbl, issues }
  }, label)
}

try {
  // 1) Offline file:// test
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
  await ctx.setOffline(true)
  const page = await ctx.newPage()
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) remoteRequests.push(r.url())
  })
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' || /INVALID_OPERATION|WebGL.*WARNING|shader.*error/i.test(m.text())) {
      errors.push('console: ' + m.text())
    }
  })

  const t0 = performance.now()
  await page.goto(pathToFileURL(HTML_PATH).href)
  await page.waitForSelector('canvas#world3d[data-ready="yes"]', { timeout: 15000 })
  const wallMs = Math.round(performance.now() - t0)
  const readyMs = await page.evaluate(() => window.__printDemo.getReadyMs())
  const initM = await page.evaluate(() => window.__printDemo.getMetrics())
  console.log(`Offline file:// loaded: readyMs=${readyMs}ms, wallMs=${wallMs}ms`)
  console.log('Init metrics:', JSON.stringify(initM))
  assert.ok(readyMs < 5000, `readyMs too slow: ${readyMs}`)
  assert.equal(initM.boneCount, 40)
  assert.equal(initM.springBones, 18)
  assert.ok(initM.meshCount >= 3)

  const glErr = await page.evaluate(() => {
    const gl = document.querySelector('#world3d').getContext('webgl2')
    return gl ? gl.getError() : -1
  })
  console.log('WebGL2 gl.getError():', glErr)
  assert.equal(glErr, 0)

  // Wait 120ms for loader fade & crisp animation frame
  await page.waitForTimeout(420)
  await page.screenshot({ path: resolve(SHOT_DIR, '01-2d-courtyard-sunny.png') })
  const ov0 = await checkNoHudOverlap(page, '2d')
  console.log('HUD check 2d:', ov0)
  assert.equal(ov0.issues.length, 0, JSON.stringify(ov0.issues))

  // Capture key scrubber keyframes along 0% -> 100%
  const keyframes = [
    [0.02, '02-seam-crossfade-02pct.png'],
    [0.14, '03-pullback-cloud-rise-14pct.png'],
    [0.24, '04-ghost-cloud-silhouette-24pct.png'],
    [0.42, '05-scan-skirt-42pct.png'],
    [0.58, '06-scan-capelet-58pct.png'],
    [0.72, '07-scan-face-eyes-72pct.png'],
    [0.86, '08-scan-ahoge-burst-86pct.png'],
    [0.94, '09-cure-sheen-94pct.png'],
  ]
  for (const [p, name] of keyframes) {
    await page.evaluate((val) => window.__printDemo.setProgress(val), p)
    await page.waitForTimeout(110)
    const m = await page.evaluate(() => window.__printDemo.getMetrics())
    console.log(`Keyframe ${Math.round(p * 100)}%: cutY=${m.cutY} phase="${m.phaseLabel}" sylviaVis=${m.sylviaVisible} fxVis=${m.fxVisible} c2dOp=${m.canvas2dOpacity}`)
    await page.screenshot({ path: resolve(SHOT_DIR, name) })
  }

  // Test close-up 360° inspect orbit while frozen at 58%
  await page.evaluate(() => {
    window.__printDemo.setProgress(0.58)
    window.__printDemo.setInspectOffset(-0.55, 0.08, -0.18)
  })
  await page.waitForTimeout(120)
  await page.screenshot({ path: resolve(SHOT_DIR, '10-closeup-orbit-58pct.png') })

  // Test Frost 2D sky + 3D Celadon/Moon contrast at 50%
  await page.evaluate(() => {
    window.__printDemo.setSky('frost')
    window.__printDemo.setProgress(0.50)
    window.__printDemo.setInspectOffset(0.18, 0.02, -0.12)
  })
  await page.waitForTimeout(550)
  await page.screenshot({ path: resolve(SHOT_DIR, '11-frost-sky-50pct.png') })

  // Reset to Sunny & test LIVE dual-paced playback: first-time 2.2s -> 3D walk -> dive back -> fast-cut 1.1s!
  await page.evaluate(() => {
    window.__printDemo.setSky('sunny')
    window.__printDemo.setPaceMode('auto')
    window.__printDemo.reset2D()
  })
  await page.waitForTimeout(120)
  await page.keyboard.press('KeyE')
  await page.waitForTimeout(120)
  const mFirst = await page.evaluate(() => window.__printDemo.getMetrics())
  console.log('Live first print:', mFirst.state, 'duration:', mFirst.activeDuration)
  assert.equal(mFirst.state, 'printing')
  assert.equal(mFirst.activeDuration, 2.2)

  // Wait until print completes into 3D
  await page.waitForFunction(() => window.__printDemo.getMetrics().state === '3d', { timeout: 6000 })
  await page.waitForTimeout(260)
  const m3d = await page.evaluate(() => window.__printDemo.getMetrics())
  console.log('Reached 3D:', JSON.stringify({ state: m3d.state, hasPrintedOnce: m3d.hasPrintedOnce, pos3d: m3d.pos3d, springAngleSum: m3d.springAngleSum }))
  assert.equal(m3d.hasPrintedOnce, true)
  assert.ok(m3d.springAngleSum > 0.05, 'Spring physics should wake up after print!')
  await page.screenshot({ path: resolve(SHOT_DIR, '12-3d-complete-tabletop.png') })
  const ov3d = await checkNoHudOverlap(page, '3d')
  console.log('HUD check 3d:', ov3d)
  assert.equal(ov3d.issues.length, 0, JSON.stringify(ov3d.issues))

  // Walk slightly left-forward with WASD to reveal the 2D translucent pale-blue anchor silhouette left behind on the photo!
  await page.keyboard.down('KeyA')
  await page.keyboard.down('KeyS')
  await page.waitForTimeout(650)
  await page.keyboard.up('KeyA')
  await page.keyboard.up('KeyS')
  await page.evaluate(() => window.__printDemo.setOrbit(0.42, 0.56, 0.92))
  await page.waitForTimeout(350)
  const mWalk = await page.evaluate(() => window.__printDemo.getMetrics())
  console.log('After 3D WASD walk:', mWalk.pos3d, 'anchor:', mWalk.anchorPos)
  assert.ok(Math.hypot(mWalk.pos3d[0] - mWalk.anchorPos[0], mWalk.pos3d[2] - mWalk.anchorPos[2]) > 0.12, 'Q-Sylvia should walk on tabletop!')
  await page.screenshot({ path: resolve(SHOT_DIR, '13-3d-walked-anchor-visible.png') })

  // Dive back into 2D via E
  await page.keyboard.press('KeyE')
  await page.waitForFunction(() => window.__printDemo.getMetrics().state === '2d', { timeout: 4000 })
  await page.waitForTimeout(160)
  console.log('Dived back to 2D successfully!')

  // Second E press should automatically trigger 1.1s fast-cut!
  await page.keyboard.press('KeyE')
  await page.waitForTimeout(100)
  const mFast = await page.evaluate(() => window.__printDemo.getMetrics())
  console.log('Live fast print:', mFast.state, 'duration:', mFast.activeDuration)
  assert.equal(mFast.state, 'printing')
  assert.equal(mFast.activeDuration, 1.1)
  await page.waitForFunction(() => window.__printDemo.getMetrics().state === '3d', { timeout: 4000 })
  console.log('Fast-cut 1.1s completed cleanly!')

  // Check HUD button click blurs cleanly (no stale focus ring)
  await page.click('#paceFast')
  const activeId = await page.evaluate(() => document.activeElement?.id || '')
  assert.equal(activeId, '', `Expected blurred focus after click, got ${activeId}`)

  await ctx.close()

  // 2) Quick local HTTP sanity check
  const server = createServer((req, res) => {
    const html = readFileSync(HTML_PATH)
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    res.end(html)
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const port = server.address().port
  const httpCtx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const httpPage = await httpCtx.newPage()
  httpPage.on('pageerror', (e) => errors.push('http pageerror: ' + e.message))
  await httpPage.goto(`http://127.0.0.1:${port}/`)
  await httpPage.waitForSelector('canvas#world3d[data-ready="yes"]', { timeout: 15000 })
  const httpReady = await httpPage.evaluate(() => window.__printDemo.getReadyMs())
  console.log(`Local HTTP loaded: readyMs=${httpReady}ms`)
  await httpCtx.close()
  server.close()

  assert.equal(remoteRequests.length, 0, `Unexpected remote requests: ${remoteRequests.join(', ')}`)
  assert.equal(errors.length, 0, `Runtime errors:\n${errors.join('\n')}`)
  console.log('ALL_CHECKS_PASSED')
} finally {
  await browser.close()
}
