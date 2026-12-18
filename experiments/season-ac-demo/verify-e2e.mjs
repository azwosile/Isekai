import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, resolve } from 'node:path'
import { readFileSync, mkdirSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import assert from 'node:assert/strict'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')

const HERE = dirname(fileURLToPath(import.meta.url))
const HTML_PATH = process.env.HTML_PATH
  ? resolve(process.env.HTML_PATH)
  : resolve(HERE, '../../public/demos/season-ac-demo.html')
const SHOT_DIR = process.env.SHOT_DIR
  ? resolve(process.env.SHOT_DIR)
  : resolve(HERE, 'dist/shots')
mkdirSync(SHOT_DIR, { recursive: true })

const sizeBytes = statSync(HTML_PATH).size
const sizeMB = Number((sizeBytes / 1024 / 1024).toFixed(2))
assert.ok(sizeMB <= 12, `File size ${sizeMB} MB exceeds 12 MB budget`)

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

try {
  // --- PART 1: Offline file:// verification ---
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
  await context.setOffline(true)
  const page = await context.newPage()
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
  const wallLoadMs = Math.round(performance.now() - t0)
  const readyMs = await page.evaluate(() => window.seasonDemo.getReadyMs())
  console.log(`Offline file:// loaded: readyMs=${readyMs} ms, wallLoadMs=${wallLoadMs} ms, size=${sizeMB} MB`)
  assert.ok(readyMs < 4000, `Expected readyMs < 4000, got ${readyMs}`)

  const gpu = await page.evaluate(() => {
    const gl = document.querySelector('#world3d').getContext('webgl2')
    const ext = gl && gl.getExtension('WEBGL_debug_renderer_info')
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'webgl2'
  })
  console.log('WebGL2 GPU:', gpu)

  // Verify real Q-Sylvia GLB rig & physics
  await page.evaluate(() => window.seasonDemo.step3D(12, 0.03))
  const m0 = await page.evaluate(() => window.seasonDemo.get3DMetrics())
  console.log('Initial 3D Metrics:', m0)
  assert.equal(m0.boneCount, 40, 'Expected 40 bones in sylvia-q-ep4-web.glb')
  assert.equal(m0.springBones, 18, 'Expected 18 spring bones')
  assert.equal(m0.heightCm, 18.1, 'Expected 18.1 cm tabletop figurine scale')
  assert.deepEqual(m0.animations.slice().sort(), ['Idle', 'Interact', 'Jump', 'Walk'])
  assert.ok(m0.springAngleSum > 0, 'Expected active 18-bone spring motion')
  assert.ok(m0.camPos[1] >= 1.09, 'Camera must stay strictly above tabletop (anti-clipping)')
  assert.equal(m0.sylviaVisible, true, 'Q-Sylvia must start visible on tabletop')

  // Shot 01: Opening 3D Tabletop + Q-Sylvia + AC Remote + Polaroid + Selfie Spot + Wall AC + Live 2D Photo
  await page.screenshot({ path: `${SHOT_DIR}/01-3d-tabletop-opening.png` })

  // Pre-snap 2D check: enter 2D via Q BEFORE AC snap and verify ZERO HUD overlap + STRICTLY NO DOUBLE-JUMP!
  await page.evaluate(() => window.seasonDemo.enter2DNow())
  await page.waitForTimeout(80)
  const preSnapAudit = await page.evaluate(() => {
    const r = (sel) => document.querySelector(sel).getBoundingClientRect()
    const intersect = (a, b) =>
      Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
      Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
    const hint = r('#seasonHint')
    const meta = r('#hud2d .meta-row')
    const banner = r('#lockBanner')
    const toast = r('#toast')
    const topRight = r('#hud2d .top-right')
    const header = r('#hud2d .header-box')
    const hudText = document.getElementById('hud2d').innerText
    const st = window.seasonDemo.get2DState()
    return {
      bannerVsHint: intersect(banner, hint),
      bannerVsMeta: intersect(banner, meta),
      toastVsHeader: intersect(toast, header),
      toastVsTopRight: intersect(toast, topRight),
      containsDoubleJumpText: hudText.includes('二段跳'),
      hasAirJumpProp: st.hasAirJumpProp,
      airDash: st.airDash,
    }
  })
  console.log('Pre-snap 2D HUD & no-double-jump audit:', preSnapAudit)
  assert.equal(preSnapAudit.bannerVsHint, 0, 'lockBanner must not overlap #seasonHint')
  assert.equal(preSnapAudit.bannerVsMeta, 0, 'lockBanner must not overlap .meta-row')
  assert.equal(preSnapAudit.toastVsHeader, 0, 'toast must not overlap 2D header-box')
  assert.equal(preSnapAudit.toastVsTopRight, 0, 'toast must not overlap 2D top-right')
  assert.equal(preSnapAudit.containsDoubleJumpText, false, 'HUD must not mention 二段跳 anywhere!')
  assert.equal(preSnapAudit.hasAirJumpProp, false, 'Player state must strictly have NO airJump property!')
  assert.equal(preSnapAudit.airDash, 1, 'Player must start with 1 air-dash ready')

  // Real browser single-jump test: jump once high, start falling mid-air, press Space again -> NO upward launch!
  await page.evaluate(() => {
    window.seasonDemo.place2D(220, 660)
    window.seasonDemo.step2D(1, { axis: 0, pressJump: true, holdJump: true })
    window.seasonDemo.step2D(34, { axis: 0, holdJump: true }) // reach apex
    window.seasonDemo.step2D(8, { axis: 0, holdJump: false }) // clearly falling, still high above ground
  })
  const midFallBefore = await page.evaluate(() => window.seasonDemo.get2DState())
  assert.equal(midFallBefore.onSlabId, null, 'Must be mid-air before second jump press')
  assert.ok(midFallBefore.vy > 30, `Must be falling before second jump press, got vy=${midFallBefore.vy}`)
  await page.evaluate(() => window.seasonDemo.step2D(4, { axis: 0, pressJump: true, holdJump: true }))
  const midFallAfter = await page.evaluate(() => window.seasonDemo.get2DState())
  assert.equal(midFallAfter.onSlabId, null, 'Must still be mid-air after second jump press')
  assert.ok(midFallAfter.vy > midFallBefore.vy, `STRICTLY NO DOUBLE-JUMP! vy must keep falling (${midFallBefore.vy} -> ${midFallAfter.vy})`)
  console.log(`Browser single-jump verified: mid-air Space press kept falling (${midFallBefore.vy} -> ${midFallAfter.vy})`)

  // Reset to clean pre-snap opening frame for Shot 12
  await page.evaluate(() => {
    window.seasonDemo.place2D(185, 660)
    window.seasonDemo.step2D(4, { axis: 0 })
  })
  await page.screenshot({ path: `${SHOT_DIR}/12-2d-presnap-locked-hud.png` })

  // Return to 3D spawn to play full canonical 3-step Polaroid flow (① AC Remote -> ② Snap AC -> ③ Selfie into 2D!)
  await page.evaluate(() => {
    window.seasonDemo.enter3DNow(false)
    window.seasonDemo.step3D(35, 0.03)
    window.seasonDemo.teleport3D('spawn')
    window.seasonDemo.set3DOrbit(0.05, 0.27, 1.64)
  })

  // Verify WASD walk + Space jump + drag orbit anti-clipping
  const xBeforeWalk = m0.sylviaPos[0]
  await page.keyboard.down('KeyD')
  await page.waitForTimeout(320)
  await page.keyboard.up('KeyD')
  await page.keyboard.press('Space')
  await page.waitForTimeout(120)
  const mWalkJump = await page.evaluate(() => window.seasonDemo.get3DMetrics())
  assert.ok(Math.abs(mWalkJump.sylviaPos[0] - xBeforeWalk) > 0.05, 'WASD must move Q-Sylvia on tabletop')
  assert.ok(mWalkJump.sylviaPos[1] > 0.83 || mWalkJump.activeAnim === 'Jump', 'Space must jump Q-Sylvia')

  // Test mouse drag downward (attempting to push camera under table) -> must stay >= 1.09!
  await page.mouse.move(640, 360)
  await page.mouse.down()
  await page.mouse.move(640, 120, { steps: 6 })
  await page.mouse.up()
  await page.waitForTimeout(120)
  const mOrbit = await page.evaluate(() => window.seasonDemo.get3DMetrics())
  assert.ok(mOrbit.camPos[1] >= 1.09, `Anti-clipping failed! camY=${mOrbit.camPos[1]}`)

  // STEP 1: Walk to AC Remote & press E to Acquire AC!
  await page.evaluate(() => {
    window.seasonDemo.set3DOrbit(0.05, 0.30, 1.56)
    window.seasonDemo.teleport3D('ac')
  })
  await page.keyboard.press('KeyE')
  await page.evaluate(() => window.seasonDemo.step3D(12, 0.03))
  const mAC = await page.evaluate(() => window.seasonDemo.get3DMetrics())
  assert.equal(mAC.acAcquired, true, 'Pressing E near AC Remote must acquire AC')
  await page.screenshot({ path: `${SHOT_DIR}/02-3d-ac-acquired.png` })

  // STEP 2: Walk to Polaroid Camera & press E to Snap Wall AC into 2D!
  await page.evaluate(() => window.seasonDemo.teleport3D('polaroid'))
  await page.keyboard.press('KeyE')
  // Step into Polaroid AC viewfinder phase (~0.45s) — verify #hud3d hidden & toast hidden!
  await page.evaluate(() => window.seasonDemo.step3D(15, 0.03))
  const vfACCheck = await page.evaluate(() => ({
    hud3dHidden: document.getElementById('hud3d').classList.contains('snap-hidden'),
    toastShown: document.getElementById('toast').classList.contains('show'),
    vfMode: document.getElementById('viewfinder').dataset.mode,
    vfVisible: !document.getElementById('viewfinder').hidden,
  }))
  assert.equal(vfACCheck.hud3dHidden, true, 'hud3d must hide cleanly while AC viewfinder is open')
  assert.equal(vfACCheck.toastShown, false, 'toast must hide cleanly while AC viewfinder is open')
  assert.equal(vfACCheck.vfMode, 'ac', 'Viewfinder mode must be ac')
  assert.equal(vfACCheck.vfVisible, true, 'Viewfinder must be visible')
  await page.screenshot({ path: `${SHOT_DIR}/03-3d-polaroid-viewfinder.png` })

  // Step into flying developing AC Polaroid print phase (~1.35s)
  await page.evaluate(() => window.seasonDemo.step3D(30, 0.03))
  await page.screenshot({ path: `${SHOT_DIR}/04-3d-ac-photo-flying.png` })

  // Step through AC merge completion (~2.4s)
  await page.evaluate(() => window.seasonDemo.step3D(35, 0.03))
  const mSnapped = await page.evaluate(() => window.seasonDemo.get3DMetrics())
  assert.equal(mSnapped.acSnapped, true, 'Polaroid sequence must complete and snap AC into 2D photo!')

  // STEP 3: Stand on glowing 「自拍取景点」 in front of Polaroid lens!
  await page.evaluate(() => {
    window.seasonDemo.teleport3D('selfie')
    window.seasonDemo.set3DOrbit(-0.48, 0.34, 1.32)
    window.seasonDemo.step3D(8, 0.03)
  })
  const postSnapOverlap = await page.evaluate(() => {
    const r = (sel) => document.querySelector(sel).getBoundingClientRect()
    const intersect = (a, b) =>
      Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
      Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
    return {
      toastVsHeader: intersect(r('#toast'), r('#hud3d .header-box')),
      toastVsPrompt: intersect(r('#toast'), r('#prompt3d')),
      toastVsTopRight: intersect(r('#toast'), r('#hud3d .top-right')),
      nearbyTarget: window.seasonDemo.get3DMetrics().nearbyTarget,
    }
  })
  console.log('Post-snap 3D Selfie Spot check:', postSnapOverlap)
  assert.equal(postSnapOverlap.nearbyTarget, 'selfie', 'Standing on Selfie Spot must target selfie')
  assert.equal(postSnapOverlap.toastVsHeader, 0, '3D toast must not overlap header-box')
  assert.equal(postSnapOverlap.toastVsPrompt, 0, '3D toast must not overlap prompt3d')
  assert.equal(postSnapOverlap.toastVsTopRight, 0, '3D toast must not overlap top-right')
  await page.screenshot({ path: `${SHOT_DIR}/05-3d-selfie-spot-ready.png` })

  // Press E at Selfie Spot -> Polaroid Selfie Viewfinder frames Q-Sylvia's face & upper body!
  await page.keyboard.press('KeyE')
  await page.evaluate(() => window.seasonDemo.step3D(20, 0.03)) // t = 0.60s (past 0.48s framebuffer capture!)
  const vfSelfie = await page.evaluate(() => ({
    hud3dHidden: document.getElementById('hud3d').classList.contains('snap-hidden'),
    toastShown: document.getElementById('toast').classList.contains('show'),
    vfMode: document.getElementById('viewfinder').dataset.mode,
    vfVisible: !document.getElementById('viewfinder').hidden,
    m: window.seasonDemo.get3DMetrics(),
  }))
  console.log('Selfie Viewfinder check:', {
    hud3dHidden: vfSelfie.hud3dHidden,
    vfMode: vfSelfie.vfMode,
    vfVisible: vfSelfie.vfVisible,
    sylviaVisible: vfSelfie.m.sylviaVisible,
    activeAnim: vfSelfie.m.activeAnim,
  })
  assert.equal(vfSelfie.hud3dHidden, true, 'hud3d must hide cleanly during Selfie Viewfinder')
  assert.equal(vfSelfie.toastShown, false, 'toast must hide cleanly during Selfie Viewfinder')
  assert.equal(vfSelfie.vfMode, 'selfie', 'Viewfinder mode must switch to selfie')
  assert.equal(vfSelfie.vfVisible, true, 'Selfie Viewfinder must be visible')
  assert.equal(vfSelfie.m.sylviaVisible, true, 'Q-Sylvia must still be visible in Selfie Viewfinder before flash')
  await page.screenshot({ path: `${SHOT_DIR}/13-3d-selfie-viewfinder.png` })

  // Step past shutter flash (~t = 1.08s) -> Q-Sylvia VANISHES from 3D tabletop + 01 Selfie Polaroid ejects right out of the Polaroid camera!
  await page.evaluate(() => window.seasonDemo.step3D(16, 0.03))
  const mSelfieVanish = await page.evaluate(() => window.seasonDemo.get3DMetrics())
  console.log('Selfie Vanish check:', {
    sylviaVisible: mSelfieVanish.sylviaVisible,
    selfiePhotoVisible: mSelfieVanish.selfiePhotoVisible,
    selfieCompleted: mSelfieVanish.selfieCompleted,
  })
  assert.equal(mSelfieVanish.sylviaVisible, false, 'Q-Sylvia MUST disappear from 3D tabletop after Selfie shutter flash!')
  assert.equal(mSelfieVanish.selfiePhotoVisible, true, 'Developing 01 Selfie Polaroid print MUST be visible!')
  await page.screenshot({ path: `${SHOT_DIR}/14-3d-selfie-vanish-print.png` })

  // Step to golden seam highlight flash (~t = 2.19s) where 01 Selfie Print empties as Sylvia steps across into 2D!
  await page.evaluate(() => window.seasonDemo.step3D(24, 0.03))
  await page.screenshot({ path: `${SHOT_DIR}/15-3d-selfie-seam-flash.png` })

  // Step through one-take camera dive into full-screen 2D (~t = 3.24s)
  await page.evaluate(() => window.seasonDemo.step3D(35, 0.03))
  const mode2d = await page.evaluate(() => window.seasonDemo.getMode())
  const stAfterDive = await page.evaluate(() => window.seasonDemo.get2DState())
  assert.equal(mode2d, '2d', 'Selfie Polaroid sequence must dive seamlessly into 2D mode!')
  assert.equal(stAfterDive.acUnlocked, true, '4-season switching must be unlocked after AC snap!')

  // Verify instant 4-season switching via click + keyboard (no stale focus ring!)
  await page.click('#btn-winter')
  await page.waitForTimeout(80)
  const focusAfterClick = await page.evaluate(() => document.activeElement?.id || '')
  assert.notEqual(focusAfterClick, 'btn-winter', 'Clicking season button must blur so focus outline never sticks')
  assert.equal((await page.evaluate(() => window.seasonDemo.get2DState())).season, 'winter')
  await page.keyboard.press('KeyR')
  await page.waitForTimeout(80)
  assert.equal((await page.evaluate(() => window.seasonDemo.get2DState())).season, 'spring')
  await page.keyboard.press('Digit2')
  await page.waitForTimeout(80)
  assert.equal((await page.evaluate(() => window.seasonDemo.get2DState())).season, 'summer')
  await page.keyboard.press('Digit3')
  await page.waitForTimeout(80)
  assert.equal((await page.evaluate(() => window.seasonDemo.get2DState())).season, 'autumn')

  // Shot 06 (Sec 01): Winter Ice-Slide Boost -> Spring Blossom Bud ↓+J Super-Bounce!
  await page.evaluate(() => {
    window.seasonDemo.place2D(660, 660, 'winter')
    window.seasonDemo.step2D(28, { axis: 1 })
    window.seasonDemo.step2D(4, { axis: 1, pressJump: true, holdJump: true })
  })
  const sIce = await page.evaluate(() => window.seasonDemo.get2DState())
  assert.ok(sIce.iceSlideJumps >= 1, `Expected Winter ice-slide jump boost, got ${sIce.iceSlideJumps}`)
  await page.evaluate(() => {
    window.seasonDemo.place2D(1380, 645, 'spring')
    window.seasonDemo.step2D(10, { axis: 1, down: true, pressAttack: true })
    window.seasonDemo.step2D(12, { axis: 1, holdJump: true })
  })
  const sBud = await page.evaluate(() => window.seasonDemo.get2DState())
  assert.ok(sBud.budSlashBoosts >= 1, `Expected Blossom Bud ↓+J super-bounce, got ${sBud.budSlashBoosts}`)
  await page.screenshot({ path: `${SHOT_DIR}/06-2d-s1-ice-slide-bud.png` })

  // Shot 07 (Sec 02): Summer Sinking Lotus Pads + Melted Ice Barrier + Thermal Bell Boost!
  await page.evaluate(() => {
    window.seasonDemo.place2D(2050, 492, 'summer')
    window.seasonDemo.step2D(14, { axis: 1 })
  })
  const sLotus = await page.evaluate(() => window.seasonDemo.get2DState())
  assert.ok(sLotus.lotusTouches >= 1, 'Expected Summer Sinking Lotus Pad touch')
  await page.evaluate(() => {
    window.seasonDemo.place2D(2545, 455, 'summer')
    window.seasonDemo.step2D(12, { axis: 1, holdJump: true, pressAttack: true })
  })
  const sSummer = await page.evaluate(() => window.seasonDemo.get2DState())
  assert.ok(sSummer.runHits >= 1, 'Summer Thermal Chime slash must boost Sylvia')
  await page.screenshot({ path: `${SHOT_DIR}/07-2d-s2-lotus-thermal-melt.png` })

  // Shot 08 (Sec 03): Winter Snow-Capped Thorns Safe + Summer Melted Icicle + Spring Vine-Sprouted Chime!
  await page.evaluate(() => {
    window.seasonDemo.place2D(4350, 480, 'winter')
    window.seasonDemo.step2D(12, { axis: 1 })
  })
  const sThornsSafe = await page.evaluate(() => window.seasonDemo.get2DState())
  assert.equal(sThornsSafe.onSlabId, 7, 'Sylvia must stand safely on Snow-Capped Thorns in Winter')
  const vineRetractedY = sThornsSafe.vineBellY
  await page.evaluate(() => {
    window.seasonDemo.place2D(5135, 360, 'spring')
    window.seasonDemo.step2D(30, { axis: 0 }) // let vine chime unfurl down to baseY=345
    window.seasonDemo.place2D(5170, 355, 'spring')
    window.seasonDemo.step2D(10, { axis: 1, pressAttack: true, holdJump: true })
  })
  const sVine = await page.evaluate(() => window.seasonDemo.get2DState())
  console.log(`Spring Vine Chime unfurl check: retractedY=${vineRetractedY} -> activeY=${sVine.vineBellY}`)
  assert.ok(sVine.vineBellY > vineRetractedY + 120, 'Vine-Sprouted Chime must unfurl downward in Spring')
  await page.screenshot({ path: `${SHOT_DIR}/08-2d-s3-thorns-icicle-vine.png` })

  // Shot 09 (Sec 04): Autumn Crumbling Leaf Ledges + Tailwind Tunnel + Alternating Autumn/Winter Bell Chain + 空中连携 Badge!
  await page.evaluate(() => {
    window.seasonDemo.place2D(6080, 372, 'autumn')
    window.seasonDemo.step2D(10, { axis: 1 })
  })
  const sCrumble = await page.evaluate(() => window.seasonDemo.get2DState())
  assert.ok(sCrumble.crumbleTouches >= 1, 'Expected Autumn Crumbling Leaf Ledge touch')
  await page.evaluate(() => {
    window.seasonDemo.place2D(6505, 390, 'autumn')
    window.seasonDemo.step2D(10, { axis: 1, pressAttack: true, holdJump: true })
    window.seasonDemo.step2D(14, { axis: 1, holdJump: true })
    window.seasonDemo.step2D(1, { axis: 1, setSeason: 'winter', holdJump: true })
    window.seasonDemo.step2D(16, { axis: 1, holdJump: true })
    window.seasonDemo.step2D(10, { axis: 1, pressAttack: true, holdJump: true })
  })
  const sChainCheck = await page.evaluate(() => {
    const r = (sel) => document.querySelector(sel).getBoundingClientRect()
    const intersect = (a, b) =>
      Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
      Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
    const combo = r('#comboBadge')
    const header = r('#hud2d .header-box')
    return {
      st: window.seasonDemo.get2DState(),
      comboShown: document.getElementById('comboBadge').textContent.includes('空中连携'),
      comboVsSection: intersect(combo, r('#sectionBadge')),
      comboVsDash: intersect(combo, r('#dashPill')),
      comboVsRetry: intersect(combo, r('#retryBtn')),
      comboVsHint: intersect(combo, r('#seasonHint')),
      headerVsTopRight: intersect(header, r('#hud2d .top-right')),
      comboVsDock: intersect(combo, r('#hud2d .season-dock')),
    }
  })
  console.log('Section 04 Aerial Combo & HUD check:', {
    aerialCombo: sChainCheck.st.aerialCombo,
    comboShown: sChainCheck.comboShown,
    comboVsSection: sChainCheck.comboVsSection,
    comboVsDash: sChainCheck.comboVsDash,
    comboVsRetry: sChainCheck.comboVsRetry,
    comboVsHint: sChainCheck.comboVsHint,
    headerVsTopRight: sChainCheck.headerVsTopRight,
    comboVsDock: sChainCheck.comboVsDock,
  })
  assert.ok(sChainCheck.st.aerialCombo >= 2, `Expected aerialCombo >= 2 in Sec 04 chain, got ${sChainCheck.st.aerialCombo}`)
  assert.equal(sChainCheck.comboShown, true, '#comboBadge must show during aerial chain')
  assert.equal(sChainCheck.comboVsSection, 0, '#comboBadge must not overlap #sectionBadge')
  assert.equal(sChainCheck.comboVsDash, 0, '#comboBadge must not overlap #dashPill')
  assert.equal(sChainCheck.comboVsRetry, 0, '#comboBadge must not overlap #retryBtn')
  assert.equal(sChainCheck.comboVsHint, 0, '#comboBadge must not overlap #seasonHint')
  assert.equal(sChainCheck.headerVsTopRight, 0, '.header-box must not overlap .top-right')
  assert.equal(sChainCheck.comboVsDock, 0, '#comboBadge must not overlap .season-dock')
  await page.screenshot({ path: `${SHOT_DIR}/09-2d-s4-crumble-tailwind-chain.png` })

  // Shot 10 (Sec 05): Double Snapshot Guard Freeze & Shatter-Pogo (J / ↓+J) + Full Air-Dash Refresh!
  await page.evaluate(() => {
    window.seasonDemo.place2D(8255, 475, 'winter')
    window.seasonDemo.step2D(6, { axis: 0 })
  })
  const sGuardFrozen = await page.evaluate(() => window.seasonDemo.get2DState())
  assert.equal(sGuardFrozen.guardStates[0].frozen, true, 'Guard #1 must be frozen in Winter')
  await page.evaluate(() => {
    window.seasonDemo.place2D(8315, 450, 'winter')
    window.seasonDemo.step2D(12, { axis: 1, pressAttack: true, holdJump: true })
  })
  const sGuardBroken = await page.evaluate(() => window.seasonDemo.get2DState())
  assert.equal(sGuardBroken.guardStates[0].broken, true, 'Slashing frozen Guard #1 must shatter it!')
  assert.equal(sGuardBroken.airDash, 1, 'Shattering frozen guard must refresh Air-Dash!')
  await page.screenshot({ path: `${SHOT_DIR}/10-2d-s5-double-guard-shatter.png` })

  // Shot 11 (Sec 06): Finale Frozen Bridge & Mini 3D Printer Terminal (E)
  await page.evaluate(() => {
    window.seasonDemo.place2D(11885, 470, 'spring')
    window.seasonDemo.step2D(6, { axis: 0 })
  })
  const sTerminal = await page.evaluate(() => window.seasonDemo.get2DState())
  assert.equal(sTerminal.nearTerminal, true, 'Must detect proximity to Mini 3D Printer terminal at Section 06 end')
  await page.screenshot({ path: `${SHOT_DIR}/11-2d-s6-finale-printer.png` })

  // Return to 3D via Mini 3D Printer (E) while in Spring -> verify Q-Sylvia REAPPEARS + EMPTY 01 Selfie Print beside Live Spring 2D Photo!
  await page.keyboard.press('KeyE')
  await page.evaluate(() => {
    window.seasonDemo.step3D(35, 0.03)
    window.seasonDemo.set3DOrbit(-0.56, 0.62, 1.98)
    window.seasonDemo.step3D(8, 0.03)
  })
  const modeBack3D = await page.evaluate(() => window.seasonDemo.getMode())
  const mReturn3D = await page.evaluate(() => window.seasonDemo.get3DMetrics())
  console.log('Return to 3D via Printer check:', {
    mode: modeBack3D,
    sylviaVisible: mReturn3D.sylviaVisible,
    selfiePhotoVisible: mReturn3D.selfiePhotoVisible,
    sylviaPos: mReturn3D.sylviaPos,
  })
  assert.equal(modeBack3D, '3d', 'Pressing E at 2D Mini Printer must return smoothly to 3D tabletop')
  assert.equal(mReturn3D.sylviaVisible, true, 'Q-Sylvia must reappear on 3D tabletop at Mini 3D Printer!')
  assert.equal(mReturn3D.selfiePhotoVisible, true, 'Empty 01 Selfie Polaroid must remain resting beside Live 2D Photo!')
  await page.screenshot({ path: `${SHOT_DIR}/16-3d-return-empty-selfie-spring.png` })

  await context.close()

  // --- PART 2: Local HTTP smoke test ---
  const htmlBytes = readFileSync(HTML_PATH)
  const server = createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    res.end(htmlBytes)
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const port = server.address().port
  const httpPage = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  httpPage.on('pageerror', (e) => errors.push('http pageerror: ' + e.message))
  httpPage.on('console', (m) => {
    if (m.type() === 'error') errors.push('http console: ' + m.text())
  })
  await httpPage.goto(`http://127.0.0.1:${port}/`)
  await httpPage.waitForSelector('canvas#world3d[data-ready="yes"]', { timeout: 15000 })
  const httpReadyMs = await httpPage.evaluate(() => window.seasonDemo.getReadyMs())
  console.log(`Local http:// loaded cleanly: readyMs=${httpReadyMs} ms`)
  assert.ok(httpReadyMs < 4000, `Expected httpReadyMs < 4000, got ${httpReadyMs}`)
  await httpPage.close()
  server.close()

  assert.deepEqual(remoteRequests, [], 'Expected 0 external CDN requests: ' + JSON.stringify(remoteRequests))
  assert.deepEqual(errors, [], 'Expected 0 console/WebGL/page errors: ' + JSON.stringify(errors))
  console.log('ALL UPGRADED E2E VERIFICATIONS PASSED!')
} finally {
  await browser.close()
}
