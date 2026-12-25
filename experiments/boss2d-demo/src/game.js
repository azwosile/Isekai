// Shared stage, rendering, input and playback. See compose.mjs for source order.

const ASSETS_DATA = window.__BOSS2D_ASSETS__;
const TAU = Math.PI * 2;
const SEASON_ORDER = ['spring', 'summer', 'autumn', 'winter'];
const SEASON_META = {
  spring: { rippleColor: '#ffd7e6' },
  summer: { rippleColor: '#ffe792' },
  autumn: { rippleColor: '#ffe38c' },
  winter: { rippleColor: '#d9f2ff' },
};

// ======================== SOUND KIT ========================
class SoundKit {
  constructor() { this.ctx = null; this.muted = false; }
  prime() {
    if (this.ctx) return this.ctx;
    // Opening the audio device can block the main thread. Do it alongside
    // the image loads, and unlock playback only on a real input gesture.
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    } catch { /* Silent play is still available. */ }
    return this.ctx;
  }
  ensure() {
    if (this.muted || !this.ctx) return null;
    if (this.ctx.state === 'suspended') {
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return null;
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }
  tone(freq, dur = 0.16, type = 'sine', gainPeak = 0.08, slideTo) {
    const c = this.ensure(); if (!c) return;
    const now = c.currentTime, osc = c.createOscillator(), g = c.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(gainPeak, now + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g); g.connect(c.destination); osc.start(now); osc.stop(now + dur + 0.02);
  }
  chime(chain = 1) {
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const f = scale[Math.max(0, chain - 1) % scale.length];
    this.tone(f, 0.28, 'triangle', 0.09); this.tone(f * 2, 0.16, 'sine', 0.04);
  }
  season(s) {
    const map = { spring: [587.33, 880], summer: [659.25, 987.77], autumn: [523.25, 783.99], winter: [783.99, 1174.66] };
    const [a, b] = map[s] || [523, 784]; this.tone(a, 0.15, 'sine', 0.06, b);
  }
  shutter() {
    this.tone(1800, 0.045, 'square', 0.05, 420);
    setTimeout(() => this.tone(920, 0.07, 'triangle', 0.045, 320), 45);
  }
  shatter() {
    this.tone(1180, 0.18, 'triangle', 0.08, 620); this.tone(1620, 0.14, 'sine', 0.05, 940);
  }
  playPrintStart(duration = 2.0) {
    const c = this.ensure(); if (!c) return;
    const now = c.currentTime, o1 = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain();
    o1.type = 'sine'; o2.type = 'triangle';
    o1.frequency.setValueAtTime(329.63, now); o1.frequency.exponentialRampToValueAtTime(659.25, now + duration * 0.85);
    o2.frequency.setValueAtTime(493.88, now); o2.frequency.exponentialRampToValueAtTime(987.77, now + duration * 0.85);
    g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(0.036, now + 0.14);
    g.gain.setValueAtTime(0.032, now + duration * 0.72); g.gain.exponentialRampToValueAtTime(0.0001, now + duration * 0.92);
    o1.connect(g); o2.connect(g); g.connect(c.destination);
    o1.start(now); o2.start(now); o1.stop(now + duration); o2.stop(now + duration);
  }
  playPrintComplete() {
    this.tone(659.25, 0.24, 'sine', 0.065);
    setTimeout(() => this.tone(987.77, 0.28, 'triangle', 0.055), 75);
    setTimeout(() => this.tone(1318.5, 0.34, 'sine', 0.05), 145);
  }
}

// ======================== SIMULATION ========================

function createBossArenaSim(initialSeason = 'winter') {
  return {
    time: 0, elapsedPlayTime: 0, phase: 1, season: initialSeason, seasonFlash: 0,
    hitstop: 0, shake: 0, screenFlash: 0, screenFlashColor: '#ffffff',
    ...freshDeskState(),
    totalHitsTaken: 0, failed: false,
    bufferedJump: 0, bufferedDash: 0, bufferedAttack: 0,
    watchActive: 0, watchCooldown: 0,
    arenaSpikes: { state: 'idle', timer: 0 },
    bannerText: '第一阶段：J 近战挥杖！别碰到暗黑希尔薇娅的身体——碰到会掉血！',
    bannerTimer: 3.4,
    player: makePlayer(220, FLOOR_Y),
    boss: makeBoss(false),
    bells: makeBells(),
    bossOrbs: [],
    groundSpikes: [],
    radialProjectiles: [],
    callouts: [],
    nextId: 1,
    events: [],
  };
}

function addCallout(sim, x, y, text, color = '#fff0ae') {
  sim.callouts.push({ id: sim.nextId++, x, y, text, color, life: 0.9, maxLife: 0.9 });
}
function setBanner(sim, text, duration = 2.6) {
  sim.bannerText = text;
  sim.bannerTimer = duration;
}

// Keep the object held by the renderer and the debug API. Recreate every
// per-attempt value, including the move-selection seed and input buffers.
function jumpToPhase(sim, targetPhase) {
  Object.assign(sim, createBossArenaSim());
  if (targetPhase === 2) {
    sim.phase = 2;
    sim.player.x = 240;
    sim.boss = makeBoss(true);
    sim.boss.ai = 'enrage_roar';
    setBanner(sim, '第二阶段 · 狂暴模式！切 2夏 消冰锥、切 4冬 灭火球！', 3.6);
  } else if (targetPhase === 3) {
    beginMirrorBreak(sim);
  }
}

function stepBossArenaSim(sim, input, dt = BOSS_STEP) {
  sim.events.length = 0;
  if (sim.failed || sim.phase === 'victory') return;
  sim.time += dt;
  sim.elapsedPlayTime += dt;
  sim.seasonFlash = Math.max(0, sim.seasonFlash - dt);
  sim.shake = Math.max(0, sim.shake - dt * 1.4);
  sim.screenFlash = Math.max(0, sim.screenFlash - dt * 2.1);
  sim.bannerTimer = Math.max(0, sim.bannerTimer - dt);
  sim.watchActive = Math.max(0, sim.watchActive - dt);
  sim.watchCooldown = Math.max(0, sim.watchCooldown - dt);

  for (const c of sim.callouts) { c.y -= 26 * dt; c.life -= dt; }
  sim.callouts = sim.callouts.filter((c) => c.life > 0);
  if (sim.boss.hitFlash > 0) sim.boss.hitFlash = Math.max(0, sim.boss.hitFlash - dt);

  // Repo stepSeasonSimulation: buffered jump/dash/attack are recorded BEFORE the
  // hit-stop early return, so presses during the tiny freeze are never lost.
  const locked = sim.phase === 3 && sim.boss.ai !== 'palm_slam_3d';
  if (locked) {
    sim.bufferedJump = sim.bufferedDash = sim.bufferedAttack = 0;
  } else {
    if (input.jumpPressed) sim.bufferedJump = BUFFER_JUMP;
    if (input.dashPressed) sim.bufferedDash = BUFFER_DASH;
    if (input.slashPressed && sim.phase < 3) sim.bufferedAttack = BUFFER_ATTACK;
  }
  if (input.watchPressed && sim.phase < 3) activateWatch(sim);

  if (sim.hitstop > 0) {
    sim.hitstop = Math.max(0, sim.hitstop - dt);
    return;
  }

  // Walk in from a far edge after victory instead of teleporting the
  // sprite. Drop through ledges using the same gravity as in combat.
  if (locked) {
    const walk = sim.boss.ai === 'boss_dying' && sim.boss.stateTimer > .27;
    stepPlayer(sim, {
      down: true, right: walk && sim.player.x < 465, left: walk && sim.player.x > ARENA_W - 465,
    }, dt);
  } else stepPlayer(sim, input, dt);
  stepBells(sim, dt);
  if (sim.phase === 3) return stepPalmSequence(sim, dt);
  stepBoss(sim, dt);
  checkBossBodyContact(sim);
  if (!sim.failed) stepArenaSpikes(sim, dt);
  if (!sim.failed) stepProjectilesAndSpikes(sim, dt);
}

// ======================== RENDERER ========================
const MINI_POSES = [
  [129, 7, 152, 346, 216, 120], [491, 7, 153, 346, 578, 120],
  [788, 6, 224, 329, 917, 115], [1146, 9, 207, 343, 1275, 119],
  [64, 365, 282, 320, 220, 111], [432, 366, 221, 339, 563, 116],
  [781, 365, 275, 326, 929, 113], [1156, 365, 216, 348, 1275, 116],
  [63, 792, 235, 281, 206, 92], [401, 782, 300, 256, 566, 84],
  [774, 723, 259, 340, 919, 116], [1174, 726, 214, 350, 1270, 120],
];
const PATH_DASH = new Path2D('M38 -5Q-22 -32 -174 -27L-57 -18L-221 -10L-74 -4L-144 10Q-27 9 38 -5');
const PATH_STREAK = new Path2D('M-14 -10L-163 -15L-84 -12L-211 -1Z');
const PATH_BELL_BODY = new Path2D('M-22 6Q-15 0 -15 -7Q-13 -24 0 -26Q13 -24 15 -7Q15 0 22 6Q0 14 -22 6Z');
const PATH_BELL_SPEC = new Path2D('M-18 2Q0 9 18 2 M-9 -7Q-8 -14 -3 -17');
const PATH_BELL_SLIP = new Path2D('M-5 0L6 0L7 25L-5 24Z');
const PATH_PETAL = new Path2D('M0 -10 C6 -8 9 -1 5 6 C2 10 -2 10 -5 6 C-9 -1 -6 -8 0 -10 Z');
const PATH_GINKGO = new Path2D('M0 17Q0 6 -16 1Q-22 -3 -16 -10Q-10 -16 -2 -15L0 -6L2 -16Q14 -16 19 -5Q19 0 13 1Q1 5 1 17Z');
const PATH_SLASH_1 = new Path2D('M17 -89 Q206 -9 30 79 Q151 -4 17 -89Z');
const PATH_SLASH_2 = new Path2D('M30 -88 Q209 -7 50 78 Q188 -5 30 -88Z');
const PATH_SLASH_3 = new Path2D('M8 -78 Q156 -25 62 44 Q160 -21 8 -78Z');
// level2(1).html renderer.sparkle(): four-point sparkle path (default colour #fffce1).
const PATH_SPARKLE = new Path2D('M0 -1 Q.08 -.08 .77 0 Q.08 .08 0 1 Q-.08 .08 -.77 0 Q-.08 -.08 0 -1');

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image load failed'));
    img.src = src;
  });
}

function chromaKey(image, hard = 105, soft = 10, mask = null) {
  const c = document.createElement('canvas');
  c.width = image.width; c.height = image.height;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  const imgData = ctx.getImageData(0, 0, image.width, image.height);
  const d = imgData.data;
  // The two palette variants share a silhouette. Use the original green screen
  // for both masks so the palette conversion cannot add opaque edge speckles.
  if (mask) ctx.drawImage(mask, 0, 0);
  const key = mask ? ctx.getImageData(0, 0, image.width, image.height).data : d;
  for (let i = 0; i < d.length; i += 4) {
    const excess = key[i + 1] - Math.max(key[i], key[i + 2]);
    if (excess > hard) d[i + 3] = 0;
    else if (excess > soft) {
      d[i + 1] = Math.min(d[i + 1], Math.max(d[i], d[i + 2]) + 8);
      d[i + 3] = Math.round(d[i + 3] * clamp((hard - excess) / (hard - soft), 0, 1));
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return c;
}

// Local ports from Four Seasons (SeasonRenderer2D). Only drawing routines are
// shared with the standalone arena, which has a fixed camera and no course data.
function makePaintedSkyCanvas(mode, baseSky) {
  const w = baseSky.width
  const h = baseSky.height
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')

  // Soft, atmospheric lineless-gouache sky keeping the genuine painted temple backdrop crisp and cohesive!
  const skyGrad = g.createLinearGradient(0, 0, 0, h)
  if (mode === 'spring') {
    skyGrad.addColorStop(0, '#5ea8ba')
    skyGrad.addColorStop(0.26, '#8fcdc9')
    skyGrad.addColorStop(0.56, '#e7dfd8')
    skyGrad.addColorStop(0.78, '#f0c8d2')
    skyGrad.addColorStop(1, '#9dc2b4')
  } else {
    skyGrad.addColorStop(0, '#146cb8')
    skyGrad.addColorStop(0.3, '#2f9ad6')
    skyGrad.addColorStop(0.62, '#78cfe6')
    skyGrad.addColorStop(0.84, '#bdecf0')
    skyGrad.addColorStop(1, '#4ca2b6')
  }
  g.fillStyle = skyGrad
  g.fillRect(0, 0, w, h)

  g.save()
  g.globalAlpha = mode === 'spring' ? 0.72 : 0.74
  g.filter =
    mode === 'spring'
      ? 'hue-rotate(-28deg) saturate(0.92) brightness(1.06)'
      : 'hue-rotate(12deg) saturate(1.18) brightness(1.04)'
  g.drawImage(baseSky, 0, 0, w, h)
  g.restore()

  // Subtle seasonal atmospheric veil (no crude flat ellipses!)
  const veil = g.createLinearGradient(0, 0, 0, h)
  if (mode === 'spring') {
    veil.addColorStop(0, 'rgba(255, 224, 232, 0.16)')
    veil.addColorStop(0.52, 'rgba(255, 240, 242, 0.14)')
    veil.addColorStop(0.82, 'rgba(248, 198, 214, 0.24)')
    veil.addColorStop(1, 'rgba(136, 184, 166, 0.34)')
  } else {
    veil.addColorStop(0, 'rgba(26, 134, 218, 0.18)')
    veil.addColorStop(0.5, 'rgba(255, 250, 214, 0.08)')
    veil.addColorStop(0.82, 'rgba(116, 222, 240, 0.22)')
    veil.addColorStop(1, 'rgba(34, 128, 158, 0.38)')
  }
  g.fillStyle = veil
  g.fillRect(0, 0, w, h)

  const sunX = mode === 'spring' ? w * 0.72 : w * 0.27
  const sunY = mode === 'spring' ? h * 0.24 : h * 0.19
  const sunGlow = g.createRadialGradient(sunX, sunY, 12, sunX, sunY, mode === 'spring' ? 420 : 480)
  if (mode === 'spring') {
    sunGlow.addColorStop(0, 'rgba(255, 250, 242, 0.68)')
    sunGlow.addColorStop(0.36, 'rgba(255, 216, 226, 0.28)')
    sunGlow.addColorStop(1, 'rgba(255, 216, 226, 0)')
  } else {
    sunGlow.addColorStop(0, 'rgba(255, 254, 228, 0.76)')
    sunGlow.addColorStop(0.32, 'rgba(255, 244, 182, 0.28)')
    sunGlow.addColorStop(1, 'rgba(148, 232, 255, 0)')
  }
  g.fillStyle = sunGlow
  g.fillRect(0, 0, w, h)

  // Soft watercolor light shafts in Summer
  if (mode === 'summer') {
    g.save()
    for (let i = 0; i < 4; i++) {
      const rx = 220 + i * 330
      const rayG = g.createLinearGradient(rx, 0, rx + 260, h * 0.76)
      rayG.addColorStop(0, 'rgba(255, 252, 220, 0.14)')
      rayG.addColorStop(1, 'rgba(255, 252, 220, 0)')
      g.fillStyle = rayG
      g.beginPath()
      g.moveTo(rx - 44, 0)
      g.lineTo(rx + 84, 0)
      g.lineTo(rx + 360, h * 0.8)
      g.lineTo(rx + 180, h * 0.8)
      g.closePath()
      g.fill()
    }
    g.restore()
  }

  // Soft feathered blossom mist horizon in Spring / sunlit sea shimmer in Summer
  const mist = g.createLinearGradient(0, h * 0.66, 0, h)
  if (mode === 'spring') {
    mist.addColorStop(0, 'rgba(255, 228, 236, 0)')
    mist.addColorStop(0.55, 'rgba(248, 206, 220, 0.28)')
    mist.addColorStop(1, 'rgba(108, 162, 146, 0.56)')
  } else {
    mist.addColorStop(0, 'rgba(134, 228, 242, 0)')
    mist.addColorStop(0.55, 'rgba(72, 184, 212, 0.26)')
    mist.addColorStop(1, 'rgba(24, 102, 134, 0.56)')
  }
  g.fillStyle = mist
  g.fillRect(0, h * 0.66, w, h * 0.34)

  return c
}

function makeWashStrip() {
  let rand = 19
  const next = () => {
    rand = (rand * 16807) % 2147483647
    return rand / 2147483647
  }
  const strip = document.createElement('canvas')
  strip.width = 1024
  strip.height = 184
  const g = strip.getContext('2d')
  for (let i = 0; i < 240; i++) {
    const x = next() * 1024
    const y = 92 + Math.sin(x * 0.01227) * 18 + (next() - 0.5) * 55
    g.save()
    g.translate(x, y)
    g.scale(2 + next() * 4, 0.35 + next() * 0.48)
    const r = 18 + next() * 36
    const shade = g.createRadialGradient(0, 0, 0, 0, 0, r)
    shade.addColorStop(0, '#fbf4df26')
    shade.addColorStop(0.76, '#f4f2ea08')
    shade.addColorStop(1, '#f4f2ea00')
    g.fillStyle = shade
    g.fillRect(-r, -r, 2 * r, 2 * r)
    g.restore()
  }
  const fade = g.createLinearGradient(0, 0, 1024, 0)
  fade.addColorStop(0, '#ffffff00')
  fade.addColorStop(0.15, '#ffffff')
  fade.addColorStop(0.85, '#ffffff')
  fade.addColorStop(1, '#ffffff00')
  g.globalCompositeOperation = 'destination-in'
  g.fillStyle = fade
  g.fillRect(0, 0, 1024, 184)
  return strip
}

function makeSkyline(seed) {
  let r = seed
  const next = () => {
    r = (r * 16807) % 2147483647
    return r / 2147483647
  }
  const towers = []
  let x = 8
  while (x < 1080) {
    const kind = Math.floor(next() * 4)
    const w = (kind === 1 ? 94 : kind === 2 ? 86 : kind === 3 ? 44 : 64) + next() * 36
    const h = (kind === 1 ? 148 : kind === 2 ? 98 : kind === 3 ? 178 : 118) + next() * 66
    towers.push({ x, w, h, kind })
    x += w + 16 + next() * 34
  }
  return towers
}

const SKYLINE_TILE = 1240
const SKYLINE_FAR = makeSkyline(1907)
const SKYLINE_NEAR = makeSkyline(4217)

function buildSkyline(towers, ground, scale) {
  const tile = SKYLINE_TILE * scale
  const W = ARENA_W
  const paths = []
  for (let ox = -tile; ox < W + 80; ox += tile) {
    for (const b of towers) {
      const w = b.w * scale
      const h = b.h * scale
      const x = ox + b.x * scale
      if (x + w < -30 || x > W + 30) continue
      const top = ground - h
      const ctx = new Path2D()
      if (b.kind === 0) {
        // Watchtower: square keep, hipped roof, slim finial.
        ctx.rect(x + w * 0.24, top + h * 0.32, w * 0.52, h * 0.68)
        ctx.moveTo(x + w * 0.06, top + h * 0.36)
        ctx.lineTo(x + w * 0.5, top + h * 0.06)
        ctx.lineTo(x + w * 0.94, top + h * 0.36)
        ctx.closePath()
        ctx.rect(x + w * 0.47, top, w * 0.06, h * 0.08)
      } else if (b.kind === 1) {
        // Three-eave pagoda.
        ctx.rect(x + w * 0.24, top + h * 0.62, w * 0.52, h * 0.38)
        ctx.moveTo(x + w * 0.04, top + h * 0.6)
        ctx.lineTo(x + w * 0.5, top + h * 0.44)
        ctx.lineTo(x + w * 0.96, top + h * 0.6)
        ctx.closePath()
        ctx.rect(x + w * 0.3, top + h * 0.36, w * 0.4, h * 0.24)
        ctx.moveTo(x + w * 0.14, top + h * 0.36)
        ctx.lineTo(x + w * 0.5, top + h * 0.18)
        ctx.lineTo(x + w * 0.86, top + h * 0.36)
        ctx.closePath()
        ctx.rect(x + w * 0.36, top + h * 0.12, w * 0.28, h * 0.2)
        ctx.moveTo(x + w * 0.2, top + h * 0.14)
        ctx.lineTo(x + w * 0.5, top)
        ctx.lineTo(x + w * 0.8, top + h * 0.14)
        ctx.closePath()
      } else if (b.kind === 2) {
        // Conservatory dome with a little finial.
        ctx.moveTo(x + w * 0.08, top + h)
        ctx.lineTo(x + w * 0.08, top + h * 0.62)
        ctx.quadraticCurveTo(x + w * 0.2, top + h * 0.02, x + w * 0.5, top + h * 0.02)
        ctx.quadraticCurveTo(x + w * 0.8, top + h * 0.02, x + w * 0.92, top + h * 0.62)
        ctx.lineTo(x + w * 0.92, top + h)
        ctx.closePath()
        ctx.rect(x + w * 0.47, top - h * 0.08, w * 0.06, h * 0.12)
      } else {
        // Slender bell spire.
        ctx.rect(x + w * 0.38, top + h * 0.34, w * 0.24, h * 0.42)
        ctx.rect(x + w * 0.24, top + h * 0.72, w * 0.52, h * 0.28)
        ctx.moveTo(x + w * 0.26, top + h * 0.36)
        ctx.lineTo(x + w * 0.5, top)
        ctx.lineTo(x + w * 0.74, top + h * 0.36)
        ctx.closePath()
      }
      paths.push(ctx)
    }
  }
  return paths
}

const farTowers = buildSkyline(SKYLINE_FAR, 680, .9);
const nearTowers = buildSkyline(SKYLINE_NEAR, 760, 1.06);

function drawStar(ctx, x, y, s, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  appendStar(ctx,x,y,s);
  ctx.fill();
}

function appendStar(ctx,x,y,s) {
  ctx.moveTo(x, y - s); ctx.lineTo(x + s * 0.24, y - s * 0.23);
  ctx.lineTo(x + s * 0.76, y); ctx.lineTo(x + s * 0.24, y + s * 0.23);
  ctx.lineTo(x, y + s); ctx.lineTo(x - s * 0.24, y + s * 0.23);
  ctx.lineTo(x - s * 0.76, y); ctx.lineTo(x - s * 0.24, y - s * 0.23);
  ctx.closePath();
}

// Season corridor atlases. The temple cracks into ruins on enrage.
// [x, y, width, height, inset to the walkable surface] in the source WebPs.
const TEMPLE_CUTS = [[34, 14, 1468, 370, 9], [43, 405, 688, 213, 7], [819, 405, 674, 243, 7]];
const RUINS_CUTS = [[24, 22, 1490, 442, 8], [55, 545, 663, 201, 8], [825, 545, 652, 201, 8]];

// Repeat the middle arch at source resolution before drawing. This gives the
// wide platform five full spans without stretching brushwork or moving its edge.
function cutPlatforms(sheet, gilded) {
  const cuts = gilded ? TEMPLE_CUTS : RUINS_CUTS;
  return cuts.map(([x, y, w, h, pad], i) => {
    const tile = document.createElement('canvas');
    const repeat = gilded ? 458 : 442;
    const joint = (gilded ? 541 : 548) - x;
    tile.width = w + (i === 0 ? 2 * repeat : 0);
    tile.height = h;
    const g = tile.getContext('2d');
    g.drawImage(sheet, x, y, w, h, 0, 0, w, h);
    if (i === 0) {
      for (let n = 1; n <= 2; n++) {
        g.drawImage(sheet, x + joint, y, w - joint, h, joint + n * repeat, 0, w - joint, h);
      }
    }
    // The left moon ledge sits just above the terminal finial in stone.webp.
    if (gilded && i === 1) g.clearRect(241, 187, 100, 30);
    if (gilded && i === 2) g.clearRect(392, 212, 280, 40);
    return { tile, pad };
  });
}

const STONE_GRADES = {
  spring: { low: 0x2c565e, mid: 0x7aa98f, high: 0xfff3eb, strength: 0.56 },
  summer: { low: 0x1a4f70, mid: 0x579ea8, high: 0xfff8de, strength: 0.52 },
  autumn: { low: 0x24405d, mid: 0x5b9591, high: 0xfff2c0, strength: 0.48 },
  winter: { low: 0x444564, mid: 0x9896af, high: 0xfff7f4, strength: 0.79 },
};

function makeGradedStoneAtlas(ruinsCanvas, gilded = false) {
  // Keep the keyed atlas at its native resolution, including the outline of each vine.
  const { width: w, height: h } = ruinsCanvas;
  const src = ruinsCanvas.getContext('2d').getImageData(0, 0, w, h).data;
  const result = {};
  for (const sId of SEASON_ORDER) {
    const grade = STONE_GRADES[sId];
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const brush = canvas.getContext('2d');
    const out = brush.createImageData(w, h);
    const px = out.data;
    const table = new Float32Array(768);
    for (let l = 0; l < 256; l++) {
      for (let c = 0; c < 3; c++) {
        const shift = 16 - c * 8;
        const a = (grade.low >> shift) & 255;
        const b = (grade.mid >> shift) & 255;
        const d = (grade.high >> shift) & 255;
        table[3 * l + c] = l < 142 ? a + (b - a) * (l / 142) : b + (d - b) * ((l - 142) / 113);
      }
    }
    for (let i = 0; i < src.length; i += 4) {
      const alpha = src[i + 3];
      if (!alpha) continue;
      const r = src[i], g = src[i + 1], b = src[i + 2];
      const lum = (r * 54 + g * 183 + b * 19) >> 8;
      const fabric = r > g * 1.42 && r > b * 1.5;
      const gold = gilded && r > b * 1.22;
      const k = fabric || gold ? 0.12 : grade.strength * (gilded ? 0.66 : 1);
      px[i] = r + (table[3 * lum] - r) * k;
      px[i + 1] = g + (table[3 * lum + 1] - g) * k;
      px[i + 2] = b + (table[3 * lum + 2] - b) * k;
      px[i + 3] = alpha;
    }
    brush.putImageData(out, 0, 0);
    result[sId] = cutPlatforms(canvas, gilded);
  }
  return result;
}

// Flat ink is visible only after liftoff. The attacking hand is the rigged mesh.
const HAND_INK = new Path2D(
  'M-53 -194 Q-6 -212 54 -190 C57 -101 80 -89 110 -62 Q138 -44 171 -22 ' +
  'L248 34 Q274 66 236 64 L125 5 Q81 -15 74 39 L50 214 Q38 251 21 225 ' +
  'L22 70 Q19 59 12 74 L-17 230 Q-31 263 -46 226 L-28 77 Q-33 65 -39 80 ' +
  'L-67 190 Q-82 215 -95 187 L-67 63 Q-70 55 -78 70 L-106 135 Q-128 151 -126 121 ' +
  'L-86 22 Q-63 -44 -53 -194Z'
);

class BossArenaRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', {alpha:false});
    this.drawDeskPaper = (ctx, sim) => this.render2DArenaTo(ctx, sim);
    const measure = () => {
      this.width = canvas.clientWidth || 1;
      this.height = canvas.clientHeight || 1;
    };
    measure();
    if (window.ResizeObserver) new ResizeObserver(measure).observe(canvas);
    else window.addEventListener('resize', measure);
    this.shots = {icicle: this.makeShot('icicle'), fire: this.makeShot('fire')};
    this.spikeStrips = new Map();
    for (const plat of ARENA_PLATFORMS) {
      if (!this.spikeStrips.has(plat.w)) this.spikeStrips.set(plat.w, this.makeSpikeStrip(plat.w));
    }
    this.resolution = 1;
    this.pressure = this.calm = this.settle = 0;
    this.deskSurface = document.getElementById('desk3d');
    this.ghosts = [];
    this.wash = makeWashStrip();
    this.assets = null;
    this.particles = [];
    this.flares = [];
    this.weights = { spring: 0, summer: 0, autumn: 0, winter: 1 };
    this.flakes = Array.from({ length: 92 }, (_, i) => ({
      x: ((i * 73.17) % 100) / 100, y: ((i * 41.83) % 100) / 100,
      r: 1.25 + (i % 5) * 0.55, phase: i * 1.13, rate: 1.2 + (i % 4) * 0.45, dy: 32 + (i % 7) * 9,
    }));
  }

  async load() {
    const [sky, frost, mini, darkImg, stone, roomTable, ruins] = await Promise.all([
      loadImage(ASSETS_DATA.sky),
      loadImage(ASSETS_DATA.frost),
      loadImage(ASSETS_DATA.mini),
      loadImage(ASSETS_DATA.darkSylvia),
      loadImage(ASSETS_DATA.stone),
      loadImage(ASSETS_DATA.roomTable).catch(() => null),
      loadImage(ASSETS_DATA.ruins),
    ]);
    this.assets = {
      skies: { spring: makePaintedSkyCanvas('spring', sky), summer: makePaintedSkyCanvas('summer', sky), autumn: sky, winter: frost },
      sylvia: chromaKey(mini, 115, 10),
      darkSylvia: chromaKey(darkImg, 92, 8, mini),
      roomTable,
      stoneAtlases: makeGradedStoneAtlas(chromaKey(ruins, 115, 10)),
      templeAtlases: makeGradedStoneAtlas(chromaKey(stone, 115, 10), true),
    };
  }

  ingestEvents(sim, sampleMotion = true) {
    const p = sim.player;
    if (sampleMotion && (sim.phase < 3 || sim.boss.ai === 'palm_slam_3d') && p.dashTicks && p.dashTicks % 3 === 1 && !sim.hitstop) {
      this.ghosts.push({ x: p.x, y: p.y, face: p.face, t: 0 });
    }
    for (const ev of sim.events) {
      if (ev.type === 'season') {
        this.flares.push({ x: sim.player.x, y: sim.player.y - 42, size: 310, color: SEASON_META[ev.season].rippleColor, kind: 'season', duration: 0.44, t: 0 });
        this.burst(sim.player.x, sim.player.y - 42, SEASON_META[ev.season].rippleColor, 18, 220, 'petal');
      } else if (ev.type === 'chime') {
        const bell = sim.bells[ev.bellId];
        if (bell) {
          // Repo renderer2d.ts bellHit feedback: precise ? 96 : 74 chord flash,
          // precise ? 16 : 11 particles, vine bells spray petals instead of sparks.
          const col = ev.kind === 'thermal' ? '#ffcf6e' : ev.kind === 'vine' ? '#ffb8d4' : ev.kind === 'winter' ? '#c8eeff' : '#a8fff2';
          this.flares.push({ x: ev.x, y: ev.y, size: ev.precise ? 96 : 74, color: col, kind: 'chord', duration: 0.35, t: 0 });
          this.burst(ev.x, ev.y, col, ev.precise ? 16 : 11, ev.precise ? 220 : 170, ev.kind === 'vine' ? 'petal' : 'spark');
        }
      } else if (ev.type === 'watch_start') {
        this.flares.push({ x: sim.player.x, y: sim.player.y - 44, size: 230, color: '#a6f4ff', kind: 'season', duration: 0.5, t: 0 });
        this.burst(sim.player.x, sim.player.y - 44, '#c8fbff', 26, 230, 'spark');
      } else if (ev.type === 'arena_spike_erupt') {
        for (const plat of ARENA_PLATFORMS) this.burst(plat.x + plat.w * 0.5, plat.y - 24, '#ff4a8c', 16, 240, 'spark');
      } else if (ev.type === 'arena_spike_orb') {
        this.flares.push({ x: ev.x, y: ev.y, size: 86, color: '#ff7aa8', kind: 'chord', duration: 0.28, t: 0 });
        this.burst(ev.x, ev.y, '#ff9ec4', 10, 180, 'spark');
      } else if (ev.type === 'boss_hit') {
        const color = ev.source === 'melee' ? '#ffe89c' : '#a8f8f0';
        // Windclock's directional hit flash and crystal sparks.
        const angle = (sim.player.swing ? -0.52 : 0.52) * sim.player.face;
        this.flares.push({ kind: 'impact', x: ev.x, y: ev.y, angle, color, size: 43, duration: 0.16, t: 0 });
        this.burst(ev.x, ev.y, color, 10, 165, 'shard');
      } else if (ev.type === 'spike_erupt') {
        this.burst(ev.x, ev.y - 16, '#ff4882', 14, 210, 'spark');
      } else if (ev.type === 'boss_enrage') {
        this.flares.push({ x: sim.boss.x, y: sim.boss.y - 54, size: 360, color: '#ff3672', kind: 'chord', duration: 0.65, t: 0 });
        this.burst(sim.boss.x, sim.boss.y - 54, '#ff4e88', 42, 340, 'spark');
      } else if (ev.type === 'radial_cast') {
        const c = ev.kind === 'icicle' ? '#a6f4ff' : '#ff8c48';
        this.flares.push({ x: ev.x, y: ev.y, size: 240, color: c, kind: 'season', duration: 0.42, t: 0 });
      } else if (ev.type === 'radial_cleared') {
        const c = ev.kind === 'icicle' ? '#ffe998' : '#a8f2ff';
        this.burst(sim.player.x, sim.player.y - 56, c, 24, 260, 'spark');
      } else if (ev.type === 'palm_slam_impact') {
        this.burst(ev.x, FLOOR_Y - 24, ev.dodged ? '#9cf8ff' : '#ff3c72', 36, 360, 'spark');
      } else if (ev.type === 'handprint_bright' || ev.type === 'launch_print_demo') {
        this.burst(sim.handprintX, 340, '#9cf8ff', 40, 320, 'spark');
      }
    }
  }

  burst(x, y, color, count, speed, kind = 'dot') {
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * TAU + (i % 3) * 0.23;
      const mag = speed * (0.45 + ((i * 37) % 100) / 140);
      this.particles.push({
        x, y, vx: Math.cos(ang) * mag, vy: Math.sin(ang) * mag - 40,
        r: 2.6 + (i % 4) * 1.1, rot: ang, vr: (i % 2 === 0 ? 1 : -1) * 4.2,
        life: 0.55 + (i % 5) * 0.08, maxLife: 0.55 + (i % 5) * 0.08, color, kind,
      });
    }
  }

  arenaRatio(dt, pixels, active) {
    const full = Math.min(window.devicePixelRatio || 1, Math.sqrt(8294400 / pixels));
    const floor = Math.min(full, Math.sqrt(1920 * 1080 / pixels));
    if (!active || !dt || document.hidden || full <= floor) return full;
    // React to accumulated missed frames only. Let a buffer resize settle
    // before judging the next window, and recover slowly to prevent flicker.
    if (this.settle > 0) this.settle -= dt;
    else {
      this.pressure = dt > .025 ? this.pressure+2 : Math.max(0, this.pressure-1);
      this.calm = dt < .021 ? this.calm+dt : Math.max(0, this.calm-.17);
      const down = this.pressure >= 20 && this.resolution > .8;
      const up = this.calm > 3.6 && this.resolution < 1;
      if (down || up) {
        this.resolution = clamp(this.resolution + (down ? -.1 : .1), .8, 1);
        this.calm = this.pressure = 0;
        this.settle = 1;
      }
    }
    return Math.max(floor, full * this.resolution);
  }

  render(sim, dt) {
    const { width, height } = this;
    // Native pixels up to a 4K framebuffer. Logical dimensions and hitboxes stay fixed.
    const dpr = this.arenaRatio(dt, width * height, sim.phase < 3);
    const cw = Math.max(1, Math.round(width * dpr));
    const ch = Math.max(1, Math.round(height * dpr));
    if (this.canvas.width !== cw || this.canvas.height !== ch) { this.canvas.width = cw; this.canvas.height = ch; }

    for (const s of SEASON_ORDER) {
      const target = s === sim.season ? 1 : 0;
      this.weights[s] += (target - this.weights[s]) * Math.min(1, dt * 8.5);
    }
    // Keep ordering for alpha blending, reuse each backing array.
    let live = 0;
    for (const gh of this.ghosts) if ((gh.t += dt) < .148) this.ghosts[live++] = gh;
    this.ghosts.length = live;
    live = 0;
    for (const pt of this.particles) {
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 260 * dt; pt.rot += pt.vr * dt;
      if ((pt.life -= dt) > 0) this.particles[live++] = pt;
    }
    this.particles.length = live;
    live = 0;
    for (const fl of this.flares) if ((fl.t += dt) < fl.duration) this.flares[live++] = fl;
    this.flares.length = live;

    const surface = this.deskSurface;
    if (this.desk && !this.deskLoading && sim.camera3D > .01) {
      this.desk.renderPaper(sim, this.drawDeskPaper);
      this.desk.draw(sim, width, height, dt);
      if (surface.hidden) surface.hidden = false;
      // Blend the first few frames while the cameras still match.
      surface.style.opacity = easePalm(sim.deskPan / .085);
      return;
    }
    if (!surface.hidden) surface.hidden = true;
    if (this.desk && !this.deskLoading && (sim.phase !== 3 || sim.handprintVisible)) this.releaseDesk();

    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = '#070511';
    ctx.fillRect(0, 0, cw, ch);

    const sx = sim.shake > 0 ? Math.sin(sim.time * 62) * sim.shake * 14 * dpr : 0;
    const sy = sim.shake > 0 ? Math.cos(sim.time * 53) * sim.shake * 10 * dpr : 0;
    const scale = Math.min(cw / ARENA_W, ch / ARENA_H);
    const dw = ARENA_W * scale, dh = ARENA_H * scale;
    // Draw vectors and atlas fragments once, directly into the display canvas.
    // Only the actual 3D desk needs its own small dynamic paper texture.
    ctx.save();
    ctx.translate(Math.round((cw - dw) / 2 + sx), Math.round((ch - dh) / 2 + sy));
    ctx.scale(scale, scale);
    ctx.beginPath(); ctx.rect(0, 0, ARENA_W, ARENA_H); ctx.clip();
    ctx.imageSmoothingEnabled = true;
    // Mitchell filtering over a full Retina sky is expensive. Keep it local
    // to the sprites, where thin hair and facial detail benefit most.
    ctx.imageSmoothingQuality = 'medium';
    this.render2DArenaTo(ctx, sim);
    ctx.restore();

    // Whole-screen brighten & pure white flash after returning to 2D handprint!
    if (sim.phase === 3 && sim.boss.ai === 'handprint_glow' && sim.handprintGlow > 0.01) {
      const g = sim.handprintGlow;
      const brightenAlpha = Math.pow(g, 1.45) * 0.72 + (g > 0.78 ? ((g - 0.78) / 0.22) ** 2 * 0.28 : 0);
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = clamp(brightenAlpha, 0, 1);
      ctx.fillRect(-30, -30, cw + 60, ch + 60);
      ctx.globalAlpha = 1;
    }

    if (sim.screenFlash > 0.01) {
      ctx.fillStyle = sim.screenFlashColor;
      ctx.globalAlpha = sim.screenFlash * 0.7;
      ctx.fillRect(-30, -30, cw + 60, ch + 60);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  prepareDesk() {
    if (this.deskLoading || this.desk || this.deskFailed) return;
    this.deskLoading = true;
    const surface = this.deskSurface;
    this.deskPaper = document.createElement('canvas');
    this.deskPaper.width = ARENA_W; this.deskPaper.height = ARENA_H;
    const load = window.SylviaKit ? Promise.resolve() : new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = './assets/sylvia-ep6.js';
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
    load.then(() => window.createSylviaDesk(surface, this.deskPaper, this.assets?.roomTable))
      .then(desk => {
        this.desk = desk;
        // Warm up the skinning shaders during the reflection’s dissolution.
        desk.draw({time:0,palmStage:'idle',palmHeight:1,palmTargetX:720,deskPan:1,camera3D:1},
          this.canvas.clientWidth, this.canvas.clientHeight, 0);
        this.deskLoading = false;
        if (sim.phase !== 3 || sim.handprintVisible) this.releaseDesk();
      }).catch(err => {
        console.warn('3D model unavailable, keeping the dodge playable', err);
        this.deskLoading = false;
        this.deskFailed = true;
        this.releaseDesk();
      });
  }

  releaseDesk() {
    this.deskPaper = null;
    if (!this.desk) return;
    this.desk.dispose();
    this.desk = null;
    const surface = this.deskSurface;
    surface.hidden = true;
    surface.width = surface.height = 1;
  }

  drawPalmOnPaper(ctx, sim) {
    const stage = sim.palmStage, locked = stage === 'lock';
    const printed = sim.handprintVisible || stage === 'dodged';
    const zoom = sim.handprintVisible ? easePalm(1 - sim.camera3D) : 0;
    const tx = printed
      ? mix(sim.handprintX, clamp(sim.handprintX, 315, ARENA_W-368), zoom)
      : sim.palmTargetX;
    const y = 536 - 158 * zoom;
    const half = sim.palmHalfWidth;
    ctx.save();
    ctx.translate(tx, y);
    ctx.globalAlpha = easePalm((sim.deskPan - 0.25)/.55);
    if (printed) {
      const k = 1 + .45*zoom;
      ctx.scale(k,k);
      // The XZ plane's yaw has the opposite sign in canvas coordinates.
      ctx.rotate(.145 - 1.45 * (tx/ARENA_W-.5)*.385);
      if (!sim.handprintVisible) ctx.globalAlpha *= easePalm((.82-sim.palmTimer)/.18);
      ctx.fillStyle = 'rgba(20, 6, 37, .86)';
      ctx.shadowColor = '#d95eae'; ctx.shadowBlur = 14;
      ctx.fill(HAND_INK);
      // Light leaks through the successful impression, echoing Sylvia's
      // interrupted projection. The outline is anchored to the ink itself.
      if (zoom > 0) {
        const glow = sim.handprintGlow;
        ctx.globalAlpha *= zoom;
        ctx.shadowColor = '#75f6ff';
        ctx.shadowBlur = 9 + 23 * glow;
        ctx.lineWidth = 1.5 + 4 * glow;
        ctx.strokeStyle = '#acfcff';
        ctx.stroke(HAND_INK);
        // Confine the expensive penumbra to the outline, not the clipped
        // lighting gradient and every individual spark underneath it.
        ctx.shadowBlur = 0; ctx.shadowColor = 'transparent';
        ctx.clip(HAND_INK);
        const light = ctx.createRadialGradient(0, 0, 1, 0, 0, 120 + 420*glow);
        light.addColorStop(0, '#faffff');
        light.addColorStop(.23, '#6bdfffbd');
        light.addColorStop(1, '#4087ed00');
        ctx.fillStyle = light;
        ctx.fillRect(-158,-210,430,465);
        ctx.fillStyle = '#cbfcff';
        ctx.beginPath();
        for (let i = 0; i < 56; i++) {
          const x = Math.sin(i * 65.1) * 116;
          const y = 249 - (i * 31 + sim.time * (36 + i%4 * 18)) % 480;
          appendStar(ctx,x,y,1.8+(i%5)*.75);
        }
        ctx.fill();
      }
    } else {
      const h = sim.palmHeight;
      const shade = ctx.createRadialGradient(0,0,8,0,0,half*(1.09+.34*h));
      shade.addColorStop(0, locked ? '#f51b5599' : '#130722b0');
      shade.addColorStop(1, '#13072200');
      ctx.fillStyle = shade;
      ctx.scale(1,1.28); ctx.fillRect(-245,-245,490,490);
      ctx.scale(1,1/1.28);
    }
    if (stage === 'aim' || locked) {
      const floor = FLOOR_Y - y;
      ctx.fillStyle = locked ? '#ff274c66' : '#f4326638';
      ctx.fillRect(-half,floor-185,2*half,190);
      ctx.strokeStyle = locked ? '#fff1c7' : '#ff568d';
      ctx.lineWidth = locked ? 7 : 5;
      if (!locked) ctx.setLineDash([13,8]);
      ctx.strokeRect(-half,floor-185,2*half,190);
      ctx.setLineDash([]);
      ctx.fillStyle = locked ? '#fff4bf' : '#ffe7f1';
      ctx.font = 'bold 38px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowColor = '#370d22'; ctx.shadowBlur = 6;
      ctx.globalAlpha *= easePalm((sim.palmHeight-.22)/.28);
      ctx.fillText(locked ? '闪避！' : '瞄准中',0,floor-211);
      if (locked) {
        ctx.fillStyle = '#fff8d4';
        for (const side of [-1, 1]) {
          if (tx + side*(half + 90) < 0 || tx + side*(half + 90) > ARENA_W) continue;
          ctx.save(); ctx.scale(side,1); ctx.translate(half+34, floor-92);
          ctx.beginPath(); ctx.moveTo(0,-12); ctx.lineTo(36,-12); ctx.lineTo(36,-32);
          ctx.lineTo(75,0); ctx.lineTo(36,32); ctx.lineTo(36,12); ctx.lineTo(0,12);
          ctx.fill(); ctx.restore();
        }
      }
    }
    if (stage==='dodged' || stage==='rearm') {
      const t = clamp(((printed ? .95 : 1.05)-sim.palmTimer)/.46,0,1);
      ctx.strokeStyle = '#adfbff';
      ctx.globalAlpha = 1-t; ctx.lineWidth = 12 - t*10;
      ctx.beginPath(); ctx.arc(0,0,130+320*t,0,TAU); ctx.stroke();
    }
    ctx.restore();
  }

  drawSkyAndSeasonParticles(ctx, sim) {
    const a = this.assets;
    if (a) {
      let total = 0;
      for (const s of SEASON_ORDER) {
        const w = this.weights[s];
        if (w < 0.003) continue;
        total += w;
        ctx.globalAlpha = w / total;
        const sky = a.skies[s];
        const k = Math.max(ARENA_W / sky.width, ARENA_H / sky.height);
        const width = sky.width * k, height = sky.height * k;
        ctx.drawImage(sky, (ARENA_W - width) / 2, (ARENA_H - height) / 2, width, height);
      }
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = '#140c28'; ctx.fillRect(0, 0, ARENA_W, ARENA_H);
    }

    // Keep the bright painted sky; reserve the deepest tones for the combat plane.
    const wash = ctx.createLinearGradient(0, 0, 0, ARENA_H);
    wash.addColorStop(0, sim.boss.enraged ? '#3b092967' : '#0d26454d');
    wash.addColorStop(0.37, sim.boss.enraged ? '#59103524' : '#18285303');
    wash.addColorStop(0.67, sim.boss.enraged ? '#31133532' : '#16395216');
    wash.addColorStop(1, sim.boss.enraged ? '#280b27b0' : '#0b23447f');
    ctx.fillStyle = wash; ctx.fillRect(0, 0, ARENA_W, ARENA_H);
    ctx.fillStyle = 'rgba(66,106,120,.12)';
    for (const tower of farTowers) ctx.fill(tower);
    ctx.fillStyle = 'rgba(36,61,92,.17)';
    for (const tower of nearTowers) ctx.fill(tower);
    ctx.save();
    ctx.globalAlpha = 0.16;
    for (const speed of [11, -14]) {
      const x0 = ((sim.time * speed) % 1320 + 1320) % 1320;
      const y = (speed > 0 ? 395 : 586) + 8 * Math.sin(sim.time * 0.22);
      for (let x = x0 - 2640; x < ARENA_W; x += 1320) ctx.drawImage(this.wash, x, y, 1590, 197);
    }
    ctx.restore();
    this.drawSeasonParticles(ctx, sim.time, false);
  }

  drawSeasonParticles(ctx, t, nearLayer) {
    const W = ARENA_W;
    const { sin, cos, max, abs } = Math;
    const span = W + 220
    ctx.save()
    for (const s of SEASON_ORDER) {
      const amount = this.weights[s]
      if (amount < 0.01) continue
      const n = s === 'winter' ? 92 : s === 'spring' ? 76 : s === 'autumn' ? 58 : 44
      const start = nearLayer ? Math.ceil(n * 0.72) : 0
      const end = nearLayer ? n : Math.ceil(n * 0.72)
      for (let i = start; i < end; i++) {
        const f = this.flakes[i]
        const a = f.phase + t * f.rate
        const r = f.r * (nearLayer ? 1.18 : 0.76)
        const dirY = s === 'summer' ? -f.dy * 0.45 : s === 'winter' ? f.dy + 22 : f.dy * 0.82
        const rawY = f.y * 950 + t * dirY * (nearLayer ? 1.25 : 1)
        const y = ((rawY % 950) + 950) % 950 - 70
        const driftX = s === 'spring' ? 36 : s === 'autumn' ? 28 : 12
        const x = (((f.x * span + t * driftX + sin(a) * 28) % span) + span) % span - 108
        if (x < -24 || x > W+24 || y < -24 || y > ARENA_H+24) continue
        ctx.globalAlpha = amount * (0.55 + 0.3 * sin(a)) * (nearLayer ? 0.88 : 1)
        if (s === 'winter') {
          ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, r * 0.9, 0, TAU); ctx.fill()
        } else if (s === 'spring') {
          ctx.save()
          ctx.translate(x, y)
          ctx.rotate(a + 0.5 * sin(a * 1.6))
          ctx.scale(r * 0.42, r * 0.34)
          ctx.fillStyle = i % 3 === 0 ? '#ffc7da' : '#ffe3ee'; ctx.fill(PATH_PETAL)
          ctx.restore()
        } else if (s === 'summer') {
          drawStar(ctx, x, y, r * 2.1, i % 2 === 0 ? '#fff7bd' : '#c8f8ff')
        } else {
          if (i % 3 === 0) {
            ctx.save()
            ctx.translate(x, y)
            ctx.rotate(a + 0.35 * sin(a * 2))
            ctx.scale(r * 0.25, r * 0.26 * max(0.26, abs(cos(a))))
            ctx.fillStyle = '#efba48'; ctx.fill(PATH_GINKGO)
            ctx.restore()
          } else {
            ctx.fillStyle = '#fff3cf'; ctx.beginPath(); ctx.arc(x, y, r * 0.65, 0, TAU); ctx.fill()
          }
        }
      }
    }
    ctx.restore()
  }

  stonework(ctx, atlas, plat) {
    if (!atlas) return false;
    const id = plat.visualType;
    const w = plat.w + (id ? 5 : 8);
    let total = 0;
    for (const season of SEASON_ORDER) {
      const k = this.weights[season];
      if (k < 0.003) continue;
      const { tile, pad } = atlas[season][id];
      const scale = w / tile.width;
      total += k;
      ctx.globalAlpha = k / total;
      ctx.drawImage(tile, plat.x + (plat.w - w) / 2, plat.y - pad * scale, w, tile.height * scale);
    }
    ctx.globalAlpha = 1;
    return total > 0;
  }

  drawPlatforms(ctx, sim) {
    const atlas = sim.phase === 1 ? this.assets?.templeAtlases : this.assets?.stoneAtlases;
    for (const plat of ARENA_PLATFORMS) {
      const drew = this.stonework(ctx, atlas, plat);
      if (!drew) {
        ctx.save();
        const g = ctx.createLinearGradient(plat.x, plat.y, plat.x, plat.y + 120);
        g.addColorStop(0, '#efe7cb'); g.addColorStop(1, '#80735f');
        ctx.fillStyle = g;
        ctx.fillRect(plat.x, plat.y, plat.w, 120);
        ctx.restore();
        continue;
      }
      ctx.save();
      // Same top-edge treatment as the season corridor's stone slabs.
      ctx.fillStyle = '#1529387a';
      ctx.fillRect(plat.x + 2, plat.y + 0.5, plat.w - 4, 2.2);
      const tier = clamp((plat.y - 280) / 440, 0, 1);
      const ao = ctx.createLinearGradient(0, plat.y + 2, 0, plat.y + 34);
      ao.addColorStop(0, `rgba(10, 28, 42, ${(0.1 + 0.1 * tier).toFixed(3)})`);
      ao.addColorStop(1, 'rgba(10, 28, 42, 0)');
      ctx.fillStyle = ao;
      ctx.fillRect(plat.x + 3, plat.y + 3, plat.w - 6, 30);
      ctx.fillStyle = `rgba(255, 246, 220, ${(0.86 - 0.28 * tier).toFixed(3)})`;
      ctx.fillRect(plat.x + 2, plat.y, plat.w - 4, 1.8);
      if (this.weights.winter > 0.05) {
        ctx.save(); ctx.globalAlpha = this.weights.winter * 0.9;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(plat.x + plat.w * 0.5, plat.y + 1.5, plat.w * 0.49, 3.2, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      if (this.weights.spring > 0.05) {
        ctx.save(); ctx.globalAlpha = this.weights.spring * 0.82;
        ctx.fillStyle = '#ffb7cf';
        for (let px = plat.x + 26; px < plat.x + plat.w - 26; px += 62) {
          ctx.beginPath(); ctx.ellipse(px, plat.y + 1, 7, 2.5, 0, 0, TAU); ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();
    }
  }

  // Bell model ported from the season corridor renderer: outlined bell body, clapper,
  // paper streamer, frost halo for winter, soft glow + hit ripple with sparkles.
  drawBell(ctx, bell, time = 0) {
    const pal = bell.kind === 'winter'
      ? { ink: '#2e6599', light: '#b6e6ff', edge: '#f0fbff' }
      : bell.kind === 'autumn'
        ? { ink: '#126e75', light: '#9cf8eb', edge: '#ebfff6' }
        : { ink: '#a8426f', light: '#ffc0d8', edge: '#fff0f6' };
    const r = bell.ring;
    ctx.save();

    // Hanging: every bell (including the right red one) uses the same plain cord.
    ctx.strokeStyle = 'rgba(255, 240, 210, 0.34)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(bell.x, 0); ctx.lineTo(bell.x, bell.y - 24); ctx.stroke();

    const recoil = bell.kick > 0 ? -Math.sin(bell.kick * Math.PI) * 7 : 0;
    // Repo renderer2d.ts swing: derived from ring & hitDir (ring decays at 1.65/s).
    const swing = r > 0 ? r * 0.44 * Math.sin((1 - r) * 26) * (bell.hitDir || 1) : 0;
    ctx.translate(bell.x, bell.y + recoil);
    ctx.rotate(swing);

    // Soft seasonal halo.
    const halo = ctx.createRadialGradient(0, 0, 4, 0, 0, 74);
    halo.addColorStop(0, pal.light + '99');
    halo.addColorStop(1, pal.light + '00');
    ctx.save();
    ctx.globalAlpha = 0.36 + r * 0.34;
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(0, 0, 74, 0, TAU); ctx.fill();
    ctx.restore();

    // Winter bell's frost ring with snow stars.
    if (bell.kind === 'winter') {
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = '#d4f3ff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(0, -4, 38, 38, 0, 0, TAU); ctx.stroke();
      for (let j = 0; j < 8; j++) {
        drawStar(ctx, Math.cos((j * TAU) / 8) * 38, -4 + Math.sin((j * TAU) / 8) * 38, 3.4, '#ffffff');
      }
      ctx.restore();
    }

    // Top stem + hanging ring.
    ctx.strokeStyle = '#76533f'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(0, -28); ctx.lineTo(0, 26); ctx.stroke();
    ctx.fillStyle = pal.edge;
    ctx.beginPath(); ctx.ellipse(0, -24, 5, 5, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = pal.edge; ctx.lineWidth = 1.4; ctx.stroke();

    // Bell body.
    ctx.fillStyle = pal.ink;
    ctx.fill(PATH_BELL_BODY);
    ctx.strokeStyle = pal.edge; ctx.lineWidth = 1.9; ctx.stroke(PATH_BELL_BODY);
    ctx.strokeStyle = '#fff3c9'; ctx.lineWidth = 1.45; ctx.stroke(PATH_BELL_SPEC);
    ctx.fillStyle = pal.light;
    ctx.beginPath(); ctx.ellipse(0, 11, 3.8, 4.2, 0, 0, TAU); ctx.fill();

    // Paper streamer below the bell.
    ctx.save();
    ctx.translate(0, 20);
    ctx.rotate(-0.14 + 0.18 * Math.sin(time * 2.4 + bell.id * 1.3) + swing * 0.65);
    ctx.fillStyle = pal.ink; ctx.fill(PATH_BELL_SLIP);
    ctx.strokeStyle = pal.edge; ctx.lineWidth = 1.1; ctx.stroke(PATH_BELL_SLIP);
    ctx.strokeStyle = '#fff0c0'; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(0, 15); ctx.stroke();
    ctx.restore();

    // Hit ripple + golden sparkles.
    if (r > 0.03) {
      ctx.save();
      ctx.globalAlpha = 0.36 + 0.56 * r;
      ctx.strokeStyle = pal.light; ctx.lineWidth = 2.3;
      const rr = 26 + (1 - r) * 66;
      ctx.beginPath(); ctx.ellipse(0, -18, rr, rr, 0, 0, TAU); ctx.stroke();
      for (let j = 0; j < 5; j++) {
        const a = (j * TAU) / 5 + r * 2;
        drawStar(ctx, Math.cos(a) * 36, Math.sin(a) * 36, 4.8 * r + 1.2, pal.edge);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  drawGroundSpikes(ctx, sim) {
    for (const sp of sim.groundSpikes) {
      ctx.save();
      if (sp.state === 'warn') {
        const pulse = 0.55 + Math.sin(sim.time * 28) * 0.45;
        ctx.fillStyle = `rgba(255, 42, 102, ${0.26 + pulse * 0.34})`;
        ctx.fillRect(sp.x - sp.w * 0.65, sp.y - 10, sp.w * 1.3, 12);
        ctx.strokeStyle = '#ff7aa8'; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(sp.x - sp.w * 0.65, sp.y - 2); ctx.lineTo(sp.x + sp.w * 0.65, sp.y - 2); ctx.stroke();
        ctx.fillStyle = '#ffcadc';
        ctx.beginPath(); ctx.moveTo(sp.x, sp.y - 34 - pulse * 8); ctx.lineTo(sp.x - 9, sp.y - 14); ctx.lineTo(sp.x + 9, sp.y - 14); ctx.closePath(); ctx.fill();
      } else if (sp.progress > 0.02) {
        const h = sp.h * sp.progress;
        const grad = ctx.createLinearGradient(sp.x, sp.y - h, sp.x, sp.y);
        grad.addColorStop(0, '#ffe6f2'); grad.addColorStop(0.28, '#ff3a7e'); grad.addColorStop(1, '#340b2c');
        ctx.fillStyle = grad; ctx.shadowColor = '#ff2870'; ctx.shadowBlur = 16;
        ctx.beginPath(); ctx.moveTo(sp.x, sp.y - h); ctx.lineTo(sp.x + sp.w * 0.45, sp.y); ctx.lineTo(sp.x - sp.w * 0.45, sp.y); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(sp.x - sp.w * 0.32, sp.y - h * 0.65); ctx.lineTo(sp.x - sp.w * 0.05, sp.y); ctx.lineTo(sp.x - sp.w * 0.62, sp.y); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(sp.x + sp.w * 0.32, sp.y - h * 0.65); ctx.lineTo(sp.x + sp.w * 0.62, sp.y); ctx.lineTo(sp.x + sp.w * 0.05, sp.y); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#ffd2e6'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(sp.x, sp.y - h); ctx.lineTo(sp.x, sp.y); ctx.stroke();
      }
      ctx.restore();
    }
  }

  // Enraged arena-wide spike skill: the same spike language as the triple ground spikes
  // but covering every standable platform (floor + both ledges) for the full 3s window.
  makeSpikeStrip(width) {
    const strip = document.createElement('canvas');
    strip.width = (width+60)*2; strip.height = (ARENA_SPIKE_HEIGHT+60)*2;
    const ctx = strip.getContext('2d'), y = ARENA_SPIKE_HEIGHT+30;
    ctx.setTransform(2,0,0,2,60,0);
    const grad = ctx.createLinearGradient(0, y - ARENA_SPIKE_HEIGHT - 8, 0, y);
    grad.addColorStop(0, '#ffe6f2'); grad.addColorStop(0.28, '#ff3a7e'); grad.addColorStop(1, '#340b2c');
    ctx.fillStyle = grad; ctx.shadowColor = '#ff2870'; ctx.shadowBlur = 14;
    ctx.beginPath();
    for (let x = 16, i = 0; x < width - 2; x += 42, i++) {
      const h = ARENA_SPIKE_HEIGHT - 8 + ((i * 7) % 3) * 5;
      ctx.moveTo(x, y - h); ctx.lineTo(x + 14, y); ctx.lineTo(x - 14, y); ctx.closePath();
      ctx.moveTo(x - 16, y - h * 0.55); ctx.lineTo(x - 22, y); ctx.lineTo(x - 6, y); ctx.closePath();
      ctx.moveTo(x + 16, y - h * 0.6); ctx.lineTo(x + 22, y); ctx.lineTo(x + 6, y); ctx.closePath();
    }
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255, 214, 232, 0.55)';
    ctx.fillRect(0, y - 2, width, 3);
    return strip;
  }

  drawArenaSpikes(ctx, sim) {
    const field = sim.arenaSpikes;
    if (!field || field.state === 'idle') return;
    const active = field.state === 'active';
    const warnK = active ? 1 : clamp(1 - field.timer / ARENA_SPIKE_WARN, 0, 1);
    for (const plat of ARENA_PLATFORMS) {
      const y = plat.y + 4;
      ctx.save();
      if (!active) {
        const pulse = 0.5 + 0.5 * Math.sin(sim.time * 30);
        ctx.fillStyle = `rgba(255, 70, 130, ${(0.2 + 0.24 * pulse).toFixed(3)})`;
        ctx.fillRect(plat.x, y - 10, plat.w, 12);
        ctx.strokeStyle = '#ff9ac0'; ctx.lineWidth = 3; ctx.setLineDash([12, 9]); ctx.lineDashOffset = -sim.time * 80;
        ctx.beginPath(); ctx.moveTo(plat.x + 4, y - 2); ctx.lineTo(plat.x + plat.w - 4, y - 2); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#ff9fc2'; ctx.globalAlpha = 0.42 + 0.45 * pulse;
        for (let x = plat.x + 18, i = 0; x < plat.x + plat.w - 4; x += 42, i++) {
          const h = 12 + warnK * 10 + (i % 3) * 3;
          ctx.beginPath(); ctx.moveTo(x, y - h); ctx.lineTo(x + 10, y); ctx.lineTo(x - 10, y); ctx.closePath(); ctx.fill();
        }
      } else {
        const strip = this.spikeStrips.get(plat.w);
        ctx.drawImage(strip, plat.x - 30, y - ARENA_SPIKE_HEIGHT - 30, strip.width/2, strip.height/2);
      }
      ctx.restore();
    }
  }

  // Player watch visual while the boss side is slowed: cool time-dilation rim + a dial
  // rotating around the slowed boss. (HUD badge shows the exact seconds / cooldown.)
  drawWatchOverlay(ctx, sim) {
    if (sim.watchActive <= 0) return;
    const k = clamp(sim.watchActive / WATCH_DURATION, 0, 1);
    ctx.save();
    const g = ctx.createRadialGradient(ARENA_W * 0.5, ARENA_H * 0.52, 180, ARENA_W * 0.5, ARENA_H * 0.52, 860);
    g.addColorStop(0, 'rgba(90, 190, 255, 0)');
    g.addColorStop(0.72, 'rgba(56, 120, 220, 0.06)');
    g.addColorStop(1, `rgba(28, 64, 170, ${((0.24 + 0.08 * Math.sin(sim.time * 9)) * k).toFixed(3)})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, ARENA_W, ARENA_H);
    const b = sim.boss;
    if (sim.phase === 1 || sim.phase === 2) {
      // Windclock dial, with independent hands that count down the remaining effect.
      ctx.save();
      ctx.translate(b.x, b.y - 52);
      ctx.rotate(sim.time * 0.44);
      ctx.strokeStyle = ctx.fillStyle = 'rgba(205, 248, 255, 0.78)';
      ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(0, 0, 104, 0, TAU); ctx.stroke();
      ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, 104 * 0.83, 0, TAU); ctx.stroke();
      for (let j = 0; j < 36; j++) {
        ctx.fillRect(-1.4, -104, 2.8, 104 * (j % 3 ? 0.068 : 0.17));
        if (j % 9 === 0) { drawStar(ctx, 0, -104, 9.8, '#fff0bd'); ctx.fillStyle = ctx.strokeStyle; }
        ctx.rotate(TAU / 36);
      }
      ctx.restore();
      ctx.strokeStyle = '#e9fbff'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
      const hand = -Math.PI / 2 + (1 - k) * TAU * 0.75;
      ctx.beginPath(); ctx.moveTo(b.x, b.y - 52); ctx.lineTo(b.x + Math.cos(hand) * 46, b.y - 52 + Math.sin(hand) * 46); ctx.stroke();
      ctx.lineWidth = 2.2;
      const hand2 = -Math.PI / 2 - (1 - k) * TAU * 2.4;
      ctx.beginPath(); ctx.moveTo(b.x, b.y - 52); ctx.lineTo(b.x + Math.cos(hand2) * 70, b.y - 52 + Math.sin(hand2) * 70); ctx.stroke();
      ctx.fillStyle = '#fff6c0'; ctx.beginPath(); ctx.arc(b.x, b.y - 52, 5, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  // Rasterize gradients and shadows once at 2x, retaining subpixel motion.
  makeShot(kind) {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 208;
    const ctx = sprite.getContext('2d');
    ctx.setTransform(2,0,0,2,104,104);
    if (kind === 'icicle') {
      ctx.shadowColor = '#70e2ff'; ctx.shadowBlur = 14;
      const ig = ctx.createLinearGradient(-18, 0, 22, 0);
      ig.addColorStop(0, '#3694d8'); ig.addColorStop(0.6, '#9cf4ff'); ig.addColorStop(1, '#ffffff');
      ctx.fillStyle = ig;
      ctx.beginPath();
      ctx.moveTo(24, 0); ctx.lineTo(-14, -9); ctx.lineTo(-20, 0); ctx.lineTo(-14, 9);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.4; ctx.stroke();
    } else {
      ctx.shadowColor = '#ff5418'; ctx.shadowBlur = 18;
      const fg = ctx.createRadialGradient(3, 0, 2, 0, 0, 20);
      fg.addColorStop(0, '#fff7c4'); fg.addColorStop(0.42, '#ff8628');
      fg.addColorStop(0.8, '#e62234'); fg.addColorStop(1, 'rgba(200, 18, 28, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath(); ctx.arc(0, 0, 20, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255, 130, 44, 0.72)';
      ctx.beginPath(); ctx.moveTo(-4, -10); ctx.lineTo(-28, 0); ctx.lineTo(-4, 10); ctx.closePath(); ctx.fill();
    }
    return sprite;
  }

  drawProjectiles(ctx, sim) {
    for (const orb of sim.bossOrbs) {
      ctx.save();
      const g = ctx.createRadialGradient(orb.x, orb.y, 2, orb.x, orb.y, orb.radius * 1.45);
      g.addColorStop(0, '#fff2f8'); g.addColorStop(0.45, '#ff387c'); g.addColorStop(1, 'rgba(160, 18, 96, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(orb.x, orb.y, orb.radius * 1.45, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#ff98be'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(orb.x, orb.y, orb.radius * 0.72, 0, TAU); ctx.stroke();
      ctx.restore();
    }

    for (const r of sim.radialProjectiles) {
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.rotate(r.angle);
      ctx.drawImage(this.shots[r.kind] || this.shots.fire, -52,-52,104,104);
      ctx.restore();
    }
  }

  drawSpriteFrame(ctx, sheet, frameIndex, x, y, face, scaleH, alpha = 1) {
    const pose = MINI_POSES[clamp(frameIndex, 0, MINI_POSES.length - 1)];
    const [sx, sy, sw, sh, anchorX, poseHeight] = pose;
    const dh = scaleH * poseHeight / 120, dw = sw * dh / sh;
    const ax = ((anchorX - sx) / sw) * dw;
    ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y); ctx.scale(face, 1);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sheet, sx, sy, sw, sh, -ax, -dh, dw, dh);
    ctx.restore();
  }

  drawShadow(ctx, actor) {
    const { x, y } = actor;
    let floor = Infinity;
    for (const plat of ARENA_PLATFORMS) {
      if (x >= plat.x && x <= plat.x + plat.w && plat.y >= y - 2) floor = Math.min(floor, plat.y);
    }
    const k = clamp(1 - (floor - y) / 220, 0, 1);
    if (!k) return;
    ctx.save();
    ctx.globalAlpha = k * 0.46;
    ctx.fillStyle = '#22344d';
    ctx.beginPath(); ctx.ellipse(x, floor + 2, 30 * k, 4.2, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }

  drawBellTarget(ctx, sim) {
    const p = sim.player;
    if (p.bellCd > 0) return;
    const axis = Number(held.has('KeyD') || held.has('ArrowRight')) - Number(held.has('KeyA') || held.has('ArrowLeft'));
    const bell = findTargetBell(sim, axis, held.has('KeyS') || held.has('ArrowDown'));
    if (!bell) return;
    // The same two rings and aim arc as the corridor use the actual hit test.
    const { x, y } = bell;
    const color = bell.kind === 'vine' ? '#ffc0d8' : bell.kind === 'winter' ? '#b6e6ff' : '#9cf8eb';
    ctx.save();
    ctx.globalAlpha = 0.75 + 0.22 * Math.sin(sim.time * 12);
    ctx.strokeStyle = color; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(x, y, 44, 0, TAU); ctx.stroke();
    ctx.globalAlpha = 0.6;
    ctx.setLineDash([8, 9]); ctx.lineDashOffset = -sim.time * 26; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(x, y, 55 + 2.5 * Math.sin(sim.time * 6), 0, TAU); ctx.stroke();
    if (Math.hypot(x - p.x, y - p.y + 46) > 64) {
      ctx.setLineDash([5, 9]);
      ctx.beginPath(); ctx.moveTo(p.x, p.y - 46);
      const lift = clamp(Math.abs(y - p.y + 46) * 0.32, 16, 96);
      ctx.quadraticCurveTo((p.x + x) / 2, Math.min(p.y - 46, y) - lift, x, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);
    const labelX = x + (p.x < x ? 60 : -60);
    ctx.fillStyle = '#123952'; ctx.strokeStyle = '#ffe49e';
    ctx.beginPath(); ctx.arc(labelX, y, 13, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff4d6'; ctx.font = 'bold 15px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('J', labelX, y + 5);
    ctx.restore();
  }

  drawPlayer(ctx, sim) {
    const p = sim.player;
    this.drawShadow(ctx, p);
    // Preserve the corridor's individual pose heights, blink and landing frame.
    let frame = sim.time % 3.75 > 3.625 ? 1 : 0;
    if (p.dashTicks > 0) frame = 9;
    else if (p.slashTimer > 0.025) frame = 11;
    else if (!p.onGround) frame = p.vy < 45 ? 2 : 3;
    else if (Math.abs(p.vx) > 26) frame = 4 + (Math.floor(p.runClock) % 4);
    else if (p.land > 0.035 || held.has('KeyS') || held.has('ArrowDown')) frame = 8;

    if (this.assets?.sylvia) {
      const sheet = this.assets.sylvia;
      if (sim.phase < 3 || sim.boss.ai === 'palm_slam_3d') {
        for (const gh of this.ghosts) {
          this.drawSpriteFrame(ctx, sheet, 9, gh.x, gh.y + 1, gh.face, 110, (1 - gh.t / 0.148) * 0.48);
        }
        ctx.save();
        if (p.dashTicks) {
          ctx.translate(p.x, p.y - 39);
          ctx.scale(p.face, 1);
          ctx.fillStyle = '#d4ffff66'; ctx.fill(PATH_DASH);
          ctx.fillStyle = '#fffde7'; ctx.fill(PATH_STREAK);
        } else if (!p.onGround && p.airDash > 0) {
          ctx.globalAlpha = 0.76 * (0.78 + 0.22 * Math.sin(sim.time * 9));
          ctx.strokeStyle = '#a6f9ff'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.ellipse(p.x, p.y - 42, 28, 38, 0, 0, TAU); ctx.stroke();
          drawStar(ctx, p.x - p.face * 26, p.y - 54, 5.5, '#fff6c4');
        }
        if (p.refresh > 0) {
          const fade = p.refresh / 0.42;
          ctx.globalAlpha = fade * 0.85;
          ctx.strokeStyle = '#a8fff7'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.ellipse(p.x, p.y - 40, 58 - fade * 32, 68 - fade * 32, 0, 0, TAU); ctx.stroke();
          drawStar(ctx, p.x - 24, p.y - 60, 7.5 * fade, '#fff6c8');
          drawStar(ctx, p.x + 24, p.y - 24, 6.5 * fade, '#9cf8ff');
        }
        ctx.restore();
      }
      const hurt = p.invuln > 0 && Math.floor(sim.time * 18) % 2 === 0;
      this.drawSpriteFrame(ctx, sheet, frame, p.x, p.y + 1, p.face, 110, hurt ? 0.5 : 1);
    } else {
      ctx.fillStyle = '#8ef5f0'; ctx.fillRect(p.x - 16, p.y - 84, 32, 84);
    }

    // level2(1).html: drawActor(...); if (player.strike > 0) drawSlash(...).
    if (p.slashTimer > 0) this.drawSlash(ctx, sim);
    if (sim.phase < 3 && p.slashCd > 0) {
      // A short trail below the feet shows when the wand can swing again.
      const k = clamp(1 - p.slashCd / SLASH_INTERVAL, 0, 1);
      const x = Math.round(p.x) - 23, y = Math.round(p.y) + 10;
      ctx.save();
      ctx.fillStyle = '#172039db';
      ctx.beginPath(); ctx.roundRect(x - 3, y - 3, 52, 7, 3.5); ctx.fill();
      ctx.fillStyle = '#ffdc91';
      ctx.fillRect(x, y - 1, 46*k, 3);
      drawStar(ctx, x + 46*k, y + .5, 4, '#fff2cb');
      ctx.restore();
    }
  }

  // Copied 1:1 from level2(1).html renderer drawSlash():
  //   n = 1 - strike/.188; aim mirrors for face<0; downward slash rotates +PI/2;
  //   otherwise aim is clamped to ±.85 and * .22; then the crescent sweeps -0.38 → +0.54 rad.
  //   alpha = clamp((1-n)*3.2, 0, 1); #f4ffff outer, season rippleColor middle, #fff7be inner,
  //   four-point sparkle at (106, 8) scale 13 (#fffce1).
  drawSlash(ctx, sim) {
    const p = sim.player;
    const n = 1 - p.slashTimer / SWING_DURATION;
    const r = p.face < 0 ? Math.atan2(Math.sin(p.aim || 0), -Math.cos(p.aim || 0)) : (p.aim || 0);
    const col = SEASON_META[sim.season].rippleColor;
    ctx.save();
    ctx.translate(p.x, p.y - 44);
    ctx.scale(p.face, 1);
    if (p.slashDown) ctx.rotate(Math.PI * 0.5);
    else ctx.rotate(clamp(r, -0.85, 0.85) * 0.22);
    ctx.rotate(-0.38 + n * 0.92);
    ctx.globalAlpha = clamp((1 - n) * 3.2, 0, 1);
    ctx.fillStyle = '#f4ffff'; ctx.fill(PATH_SLASH_1);
    ctx.fillStyle = col; ctx.fill(PATH_SLASH_2);
    ctx.fillStyle = '#fff7be'; ctx.fill(PATH_SLASH_3);
    // renderer.sparkle(106, 8, 13) — default #fffce1.
    ctx.save();
    ctx.translate(106, 8); ctx.scale(13, 13);
    ctx.fillStyle = '#fffce1'; ctx.fill(PATH_SPARKLE);
    ctx.restore();
    ctx.restore();
  }

  energyOrb(ctx, x, y, r, color, alpha = 1) {
    ctx.save();
    ctx.globalAlpha *= alpha;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.35, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    drawStar(ctx, x, y, r * 0.55, '#ffffff');
    ctx.restore();
  }

  aimReticle(ctx, x, y, r, color, time, style = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(time * 1.8);
    ctx.strokeStyle = color; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    if (style % 2 === 0) {
      for (let k = 0; k < 3; k++) {
        ctx.beginPath(); ctx.arc(0, 0, r, k * TAU / 3 + 0.22, k * TAU / 3 + 1.28); ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(0, 0, r * 0.42, 0, TAU); ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(0, -r); ctx.lineTo(r, 0); ctx.lineTo(0, r); ctx.lineTo(-r, 0); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, r * 0.4, 0, TAU); ctx.stroke();
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2;
        ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5);
        ctx.lineTo(Math.cos(a) * r * 0.88, Math.sin(a) * r * 0.88); ctx.stroke();
      }
    }
    ctx.restore();
    drawStar(ctx, x, y, 7 + 2 * Math.sin(time * 14), '#ffffff');
  }

  // A thin exposure line eats through the paper double. Its fragments
  // keep the hit position, even for a finishing blow on a floating island.
  dissolveMirror(ctx, sim) {
    const b = sim.boss, k = sim.bossDeathProgress;
    const cut = 138 * easePalm((k - .03) / .78);
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.save();
    ctx.beginPath(); ctx.rect(-110, -143, 220, 149 - cut); ctx.clip();
    if (this.assets?.darkSylvia) {
      this.drawSpriteFrame(ctx, this.assets.darkSylvia, 8, 0, 0, b.face, 118, 1 - .55*k);
    }
    ctx.restore();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.sin(Math.PI*k) * .86;
    const bloom = ctx.createRadialGradient(0,-cut,2,0,-cut,77);
    bloom.addColorStop(0, '#f697ed');
    bloom.addColorStop(1, '#9333e100');
    ctx.fillStyle = bloom;
    ctx.fillRect(-78,-cut-78,156,156);
    ctx.fillStyle = '#ffeba5';
    ctx.fillRect(-64, -cut, 128, 1.7);
    for (let i=0; i<53; i++) {
      const t = clamp((k - (i%12)*.043) * 2.05, 0, 1);
      if (t === 0 || t === 1) continue;
      ctx.save();
      ctx.translate(Math.sin(i*2.38)*(25+t*(40+i%9*11)), -9*(i%12)-t*(66+i%5*32));
      ctx.rotate(6*t + 2*i);
      ctx.globalAlpha = Math.sin(Math.PI*t);
      ctx.fillStyle = ['#ad89ff','#e85abb','#ffddb8'][i%3];
      ctx.fillRect(-3, -4, 3+i%6, 6+i%7);
      ctx.restore();
    }
    ctx.restore();
  }

  // The interrupted projection starts printing again, then a hand passes
  // across the light. This drawing follows the player onto the live paper.
  drawProjection(ctx, sim) {
    const p = sim.player;
    const t = sim.boss.ai === 'paper_light' ? sim.boss.stateTimer : PAPER_LIGHT + sim.boss.stateTimer;
    const glow = easePalm(t/.52) * (1-easePalm((t-1.55)/1.08));
    if (glow > 0) {
      ctx.save();
      ctx.translate(p.x,p.y);
      ctx.globalCompositeOperation = 'lighter';
      const beam = ctx.createLinearGradient(0, 0, 0, -390);
      beam.addColorStop(0, '#62f9ff9e'); beam.addColorStop(.56, '#37d9ff35'); beam.addColorStop(1, '#32aaff00');
      ctx.fillStyle = beam;
      ctx.globalAlpha = glow * .66;
      ctx.fillRect(-58,-390,116,390);
      ctx.strokeStyle = '#83faff';
      for (let i=0; i<5; i++) {
        const a = (t*.49+i*.2)%1;
        ctx.globalAlpha = glow*(1-a)*.87;
        ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.ellipse(0,-a*a*285,64-a*11,12,0,0,TAU); ctx.stroke();
      }
      for (let i=0; i<43; i++) {
        const a = (t * (.38+i%5*.07) + i*.618)%1;
        ctx.globalAlpha = glow * Math.sin(a*Math.PI);
        ctx.fillStyle = i%4 ? '#89eaff' : '#fff5d8';
        ctx.fillRect(Math.sin(i*57.13)*69,-a*270,1.8,4+i%6);
      }
      ctx.restore();
    }
    const creep = easePalm((t-1.27)/1.65);
    if (!creep) return;
    ctx.save();
    ctx.globalAlpha = .53*creep*(1-easePalm((t-PAPER_LIGHT-.1)/1.36));
    ctx.translate(p.x - 135 + 110*creep, -370 + 682*creep);
    ctx.rotate(-.29+.42*creep);
    ctx.scale(2.22,2.22);
    ctx.fillStyle = '#120b2c';
    ctx.shadowBlur = 32; ctx.shadowColor = '#1d0b3e';
    ctx.fill(HAND_INK);
    ctx.restore();
  }

  markSylvia(ctx, sim) {
    const p = sim.player;
    ctx.save();
    ctx.translate(p.x,p.y);
    ctx.lineWidth=4;
    ctx.strokeStyle='#9bfaff';
    ctx.shadowColor='#147cbe'; ctx.shadowBlur=8;
    ctx.beginPath(); ctx.ellipse(0,0,39,8,0,0,TAU); ctx.stroke();
    ctx.translate(0,-137+4*Math.cos(sim.time*7));
    ctx.fillStyle='#d3ffff';
    ctx.beginPath(); ctx.moveTo(-14,-11);ctx.lineTo(0,5);ctx.lineTo(14,-11);ctx.closePath();ctx.fill();
    ctx.restore();
  }

  drawBoss(ctx, sim) {
    const b = sim.boss;
    if (sim.bossDead && b.ai !== 'boss_dying') return;

    if (b.ai === 'boss_dying') {
      this.dissolveMirror(ctx, sim);
      return;
    }

    const t = sim.time;
    const seqStyle = (b.attackSeq || 0) % 2;
    const accent = seqStyle ? '#ff4c88' : '#c46bff';

    // ================= P1 / P2 attack choreography =================

    // --- mirror_lock: an aiming beam draws from her raised hand to a spinning reticle,
    //     and energy gathers in her palm.
    if (b.ai === 'mirror_lock') {
      const lockDur = b.enraged ? 0.46 : 0.62;
      const k = clamp(b.stateTimer / lockDur, 0, 1);
      const gx = b.x + b.face * 26, gy = b.y - 50;
      ctx.save();
      const lg = ctx.createLinearGradient(gx, gy, b.lockTargetX, b.lockTargetY - 44);
      lg.addColorStop(0, accent); lg.addColorStop(1, 'rgba(255,255,255,0.03)');
      ctx.globalAlpha = 0.42 + 0.34 * Math.sin(t * 28);
      ctx.strokeStyle = lg; ctx.lineWidth = 2 + k * 2;
      ctx.setLineDash([18, 10]); ctx.lineDashOffset = -t * 260;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(b.lockTargetX, b.lockTargetY - 44); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      this.aimReticle(ctx, b.lockTargetX, b.lockTargetY - 44, 26 + k * 8, accent, t, seqStyle);
      this.energyOrb(ctx, gx, gy, 5 + k * 15, accent, 0.85);
    }

    // --- mirror_lunge: a long comet-like streak + spinning blade arcs around the dash.
    if (b.ai === 'mirror_lunge') {
      const sp = Math.max(1, Math.hypot(b.vx, b.vy));
      const ux = b.vx / sp, uy = b.vy / sp;
      const tx = b.x - ux * 230, ty = (b.y - 48) - uy * 230;
      ctx.save();
      const tg = ctx.createLinearGradient(tx, ty, b.x, b.y - 48);
      tg.addColorStop(0, 'rgba(0,0,0,0)'); tg.addColorStop(0.65, accent); tg.addColorStop(1, '#ffffff');
      ctx.globalAlpha = 0.52; ctx.strokeStyle = tg; ctx.lineWidth = 28; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(b.x, b.y - 48); ctx.stroke();
      ctx.globalAlpha = 0.86; ctx.lineWidth = 5; ctx.strokeStyle = '#fff2fa';
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(b.x, b.y - 48); ctx.stroke();
      ctx.restore();
      ctx.save();
      ctx.translate(b.x, b.y - 50);
      ctx.rotate(t * (seqStyle ? -16 : 16));
      ctx.strokeStyle = accent; ctx.lineWidth = 5; ctx.globalAlpha = 0.68; ctx.lineCap = 'round';
      for (let j = 0; j < 2; j++) {
        ctx.beginPath(); ctx.arc(0, 0, 52, j * Math.PI, j * Math.PI + 1.2); ctx.stroke();
      }
      ctx.restore();
    }

    // --- spike_cast: she crouches and a shock ring bursts at her feet.
    if (b.ai === 'spike_cast') {
      const dur = b.enraged ? 0.38 : 0.5;
      const k = clamp(b.stateTimer / dur, 0, 1);
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.scale(1, 0.32);
      ctx.strokeStyle = seqStyle ? '#ff5b8d' : '#b56bff'; ctx.lineWidth = 5;
      ctx.globalAlpha = (1 - k) * 0.8 + 0.14;
      ctx.beginPath(); ctx.arc(0, 0, 36 + k * 92, 0, TAU); ctx.stroke();
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(0, 0, 24 + k * 52, 0, TAU); ctx.stroke();
      ctx.restore();
    }

    // --- ranged_cast: a muzzle orb blooms at her extended hand.
    if (b.ai === 'ranged_cast') {
      const dur = b.enraged ? 0.38 : 0.5;
      const k = clamp(b.stateTimer / dur, 0, 1);
      const hx = b.x + b.face * 36, hy = b.y - 48;
      this.energyOrb(ctx, hx, hy, 14 + (1 - k) * 14, '#ff5c9c', 0.9);
      ctx.save();
      ctx.strokeStyle = '#ff9ec4'; ctx.lineWidth = 2.4;
      ctx.globalAlpha = 0.3 + 0.4 * Math.sin(t * 30);
      ctx.beginPath(); ctx.arc(hx, hy, 18 + k * 26, 0, TAU); ctx.stroke();
      ctx.restore();
    }

    // --- enrage_roar: expanding crimson shock rings.
    if (b.ai === 'enrage_roar') {
      const k = clamp(b.stateTimer / 0.7, 0, 1);
      ctx.save();
      ctx.strokeStyle = '#ff5c94'; ctx.lineWidth = 4;
      ctx.globalAlpha = (1 - k) * 0.85;
      ctx.beginPath(); ctx.arc(b.x, b.y - 48, 24 + k * 150, 0, TAU); ctx.stroke();
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(b.x, b.y - 48, 14 + k * 90, 0, TAU); ctx.stroke();
      ctx.restore();
    }

    // --- radial_charge: a turning rune ring and converging sparks in the element's colour.
    if (b.ai === 'radial_charge') {
      const k = clamp(b.stateTimer / 0.45, 0, 1);
      const col = b.pendingRadialKind === 'icicle' ? '#8eeaff' : '#ff7b36';
      ctx.save();
      ctx.translate(b.x, b.y - 48);
      ctx.rotate(t * 2.2);
      ctx.strokeStyle = col; ctx.lineWidth = 4;
      ctx.globalAlpha = 0.35 + k * 0.65;
      ctx.setLineDash([26, 14]); ctx.lineDashOffset = -t * 180;
      ctx.beginPath(); ctx.arc(0, 0, 92 - k * 42, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.5;
      for (let j = 0; j < 4; j++) {
        ctx.beginPath(); ctx.arc(0, 0, 48 + k * 12, j * Math.PI / 2 + 0.2, j * Math.PI / 2 + 0.95); ctx.stroke();
      }
      ctx.restore();
      for (let j = 0; j < 6; j++) {
        const a = j * TAU / 6 + t * 1.5;
        const rr = 110 - k * 70;
        drawStar(ctx, b.x + Math.cos(a) * rr, b.y - 48 + Math.sin(a) * rr, 4, col);
      }
    }

    // --- arena_spike_cast (NEW enraged skill): channeling circle + rising spike shards around her.
    if (b.ai === 'arena_spike_cast') {
      const tt = b.stateTimer;
      const spikeActive = tt >= ARENA_SPIKE_WARN && tt < ARENA_SPIKE_WARN + ARENA_SPIKE_DURATION;
      const charge = clamp(tt / ARENA_SPIKE_WARN, 0, 1);
      ctx.save();
      ctx.translate(b.x, b.y - 52);
      ctx.rotate(t * (spikeActive ? 3.4 : 1.6));
      ctx.strokeStyle = spikeActive ? '#ff5a92' : '#ffb64a'; ctx.lineWidth = 4;
      ctx.globalAlpha = 0.55 + 0.3 * Math.sin(t * 24);
      ctx.setLineDash([16, 10]);
      ctx.beginPath(); ctx.arc(0, 0, spikeActive ? 86 : 78 - charge * 24, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      for (let j = 0; j < 8; j++) {
        const a = j * TAU / 8 + t * 1.2;
        const rr = 62 + 8 * Math.sin(t * 7 + j);
        ctx.save();
        ctx.fillStyle = spikeActive ? '#ff6b9d' : '#ffd36a';
        ctx.globalAlpha = 0.8;
        ctx.translate(b.x + Math.cos(a) * rr, b.y - 52 + Math.sin(a) * rr * 0.55);
        ctx.rotate(a + Math.PI / 2);
        ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(6, 8); ctx.lineTo(-6, 8); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }

    // Keep a distinct lunge trail without a second silhouette on a normal run.
    for (const ghost of b.afterimages) {
      if (this.assets?.darkSylvia) {
        this.drawSpriteFrame(ctx, this.assets.darkSylvia, ghost.frame, ghost.x, ghost.y + 1, ghost.face, 118, ghost.alpha * 0.48);
      }
    }

    if (b.enraged) {
      ctx.save();
      const aura = ctx.createRadialGradient(b.x, b.y - 54, 14, b.x, b.y - 54, 86);
      aura.addColorStop(0, 'rgba(255, 50, 110, 0.42)');
      aura.addColorStop(0.6, 'rgba(180, 24, 96, 0.16)');
      aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath(); ctx.arc(b.x, b.y - 54, 86, 0, TAU); ctx.fill();
      ctx.restore();
    }

    this.drawShadow(ctx, b);

    // Pose selection — each attack uses a distinct silhouette.
    let frame = 0;
    if (b.ai === 'mirror_lunge') frame = 9;
    else if (b.ai === 'jump_chase') frame = b.vy < 0 ? 2 : 3;
    else if (b.ai === 'mirror_lock') frame = seqStyle ? 11 : 10;
    else if (b.ai === 'spike_cast') frame = 8;
    else if (b.ai === 'ranged_cast') frame = 11;
    else if (b.ai === 'radial_charge' || b.ai === 'enrage_roar' || b.ai === 'arena_spike_cast') frame = 10;
    else if (b.ai === 'radial_recover') frame = 8;
    else if (Math.abs(b.vx) > 25) frame = 4 + (Math.floor(sim.time * 10) % 4);

    // Squash / stretch / lean so every cast reads as motion instead of a frozen frame.
    let sx = 1, sy = 1, brot = 0, jx = 0, jy = 0;
    if (b.ai === 'mirror_lock') {
      sx = sy = 1 + 0.04 * Math.sin(t * 46);
      jx = Math.sin(t * 80) * 1.4;
    } else if (b.ai === 'mirror_lunge') {
      sx = 1.1; sy = 0.93;
      brot = Math.atan2(b.vy, Math.abs(b.vx) || 1) * 0.35 * b.face;
    } else if (b.ai === 'spike_cast') {
      const s = Math.sin(Math.min(1, b.stateTimer / (b.enraged ? 0.38 : 0.5)) * Math.PI);
      sx = 1 + 0.07 * s; sy = 1 - 0.1 * s;
    } else if (b.ai === 'ranged_cast') {
      const s = Math.sin(Math.min(1, b.stateTimer / (b.enraged ? 0.38 : 0.5)) * Math.PI);
      sx = 1.04; sy = 0.97; jx = b.face * 6 * s;
    } else if (b.ai === 'radial_charge') {
      sx = 1 + 0.02 * Math.sin(t * 26); sy = 1 + 0.045 * Math.sin(t * 26);
      brot = 0.02 * Math.sin(t * 20);
    } else if (b.ai === 'enrage_roar') {
      const s = Math.sin(t * 34);
      sx = 1 + 0.05 * s; sy = 1 + 0.05 * s;
    } else if (b.ai === 'arena_spike_cast') {
      const s = Math.sin(t * 22);
      sx = 1 + 0.03 * s; sy = 1 - 0.02 * s; brot = 0.025 * Math.sin(t * 3.2);
      jy = -5 - 3 * Math.sin(t * 4.5);
    } else if (b.ai === 'radial_recover') {
      sx = 1.03; sy = 0.95;
    } else if (b.ai === 'jump_chase') {
      sy = 1.03;
    }

    if (this.assets?.darkSylvia) {
      ctx.save();
      // A slim, cool rim on the dark sprite keeps hair and wand legible.
      ctx.shadowColor = b.enraged ? '#ff9cda' : '#fff1d8';
      ctx.shadowBlur = 2.5 * ctx.getTransform().a;
      if (b.hitFlash > 0) ctx.filter = 'brightness(2.2) saturate(0.4)';
      ctx.translate(b.x + jx, b.y + 1 + jy);
      ctx.rotate(brot);
      ctx.scale(sx, sy);
      this.drawSpriteFrame(ctx, this.assets.darkSylvia, frame, 0, 0, b.face, 118, 1);
      ctx.restore();
    } else {
      ctx.fillStyle = '#ff4480'; ctx.fillRect(b.x - 22, b.y - 96, 44, 96);
    }
  }

  drawParticlesAndFlares(ctx) {
    for (const fl of this.flares) {
      const k = clamp(fl.t / fl.duration, 0, 1);
      ctx.save();
      ctx.globalAlpha = (1 - k) * 0.72;
      ctx.strokeStyle = fl.color; ctx.lineWidth = (1 - k) * 7 + 1.5;
      ctx.beginPath(); ctx.arc(fl.x, fl.y, 18 + k * fl.size, 0, TAU); ctx.stroke();
      if (fl.kind === 'impact') {
        const fade = 1 - k, half = 66 + 14 * k;
        ctx.translate(fl.x, fl.y); ctx.rotate(fl.angle);
        ctx.globalAlpha = fade; ctx.fillStyle = '#fff9d8';
        ctx.beginPath(); ctx.moveTo(-half, 0);
        ctx.quadraticCurveTo(0, -8 * fade - 2, half, 0);
        ctx.quadraticCurveTo(0, 8 * fade + 2, -half, 0);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
    for (const pt of this.particles) {
      const k = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.save(); ctx.globalAlpha = k; ctx.translate(pt.x, pt.y); ctx.rotate(pt.rot);
      if (pt.kind === 'petal') {
        ctx.scale(pt.r * 0.34, pt.r * 0.34); ctx.fillStyle = pt.color; ctx.fill(PATH_PETAL);
      } else if (pt.kind === 'shard') {
        const size = pt.r * 1.8 * k;
        ctx.fillStyle = pt.color;
        ctx.beginPath(); ctx.moveTo(0, -size); ctx.lineTo(0.45 * size, 0);
        ctx.lineTo(0, size); ctx.lineTo(-0.45 * size, 0); ctx.closePath(); ctx.fill();
      } else if (pt.kind === 'spark') {
        drawStar(ctx, 0, 0, pt.r * 2.2, pt.color);
      } else {
        ctx.fillStyle = pt.color; ctx.beginPath(); ctx.arc(0, 0, pt.r, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
  }

  drawCallouts(ctx, sim) {
    ctx.save();
    ctx.font = '700 17px "PingFang SC", system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.strokeStyle = '#162138d9'; ctx.lineJoin = 'round'; ctx.lineWidth = 3.5;
    for (const c of sim.callouts) {
      ctx.globalAlpha = clamp(2 * c.life / c.maxLife, 0, 1);
      const half = ctx.measureText(c.text).width / 2 + 4;
      const x = clamp(c.x, half, ARENA_W - half);
      const y = Math.max(22, c.y - (1 - c.life / c.maxLife) * 30);
      ctx.strokeText(c.text, x, y);
      ctx.fillStyle = c.color; ctx.fillText(c.text, x, y);
    }
    ctx.restore();
  }

  render2DArenaTo(ctx, sim) {
    this.drawSkyAndSeasonParticles(ctx, sim);
    this.drawPlatforms(ctx, sim);
    for (const bell of sim.bells) this.drawBell(ctx, bell, sim.time);
    // Only the scenery remains behind the failed print.
    if (sim.failed && sim.phase !== 3) return;
    if (sim.handprintVisible || (sim.phase === 3 && sim.camera3D > 0)) this.drawPalmOnPaper(ctx, sim);
    this.drawGroundSpikes(ctx, sim);
    this.drawArenaSpikes(ctx, sim);
    if (sim.phase < 3) this.drawBellTarget(ctx, sim);
    this.drawBoss(ctx, sim);
    if (sim.boss.ai === 'palm_slam_3d' && !sim.failed) this.markSylvia(ctx, sim);
    this.drawPlayer(ctx, sim);
    if (sim.boss.ai === 'paper_light' || (sim.boss.ai === 'pan_to_deskside' && !sim.retryingPalm)) {
      this.drawProjection(ctx, sim);
    }
    this.drawProjectiles(ctx, sim);
    this.drawSeasonParticles(ctx, sim.time, true);
    this.drawParticlesAndFlares(ctx);
    this.drawCallouts(ctx, sim);
    this.drawWatchOverlay(ctx, sim);
  }
}

// ======================== MAIN BOOTSTRAP ========================
const canvas = document.querySelector('#arena');
const seasonBtns = [...document.querySelectorAll('[data-season]')];
const loadingEl = document.querySelector('#loading');
const printDemoLayer = document.querySelector('#printDemoLayer');
const printDemoFrame = document.querySelector('#printDemoFrame');
const storyLink = window.frameElement?.storyLink;
const music = storyLink?.music;
printDemoFrame.storyMode = !!storyLink;
let sealedPhoto, finished = false;

function openRepoPrintTransitionDemo() {
  window.arenaMeter?.reset();
  cancelAnimationFrame(pendingFrame);
  printDemoLayer.hidden = false;
  narrationLabel.classList.add('camera');
  clearInput();
  printDemoFrame.src = './print-transition-demo.html?autoplay=1&duel=1&v=perf8voice';
  printDemoFrame.focus();
}

function closeRepoPrintTransitionDemo() {
  if (!printDemoLayer.hidden) {
    lastTime = performance.now();
    accumulator = 0;
    pendingFrame = requestAnimationFrame(loop);
  }
  printDemoLayer.hidden = true;
  narrationLabel.classList.remove('camera');
  printDemoFrame.src = 'about:blank';
}

const sfx = new SoundKit();
function unlockAudio() {
  music?.unlock();
  if (!sfx.ctx) sfx.prime();
  sfx.ensure();
}
window.addEventListener('pointerdown', unlockAudio, {capture:true,once:true});
window.addEventListener('keydown', unlockAudio, {capture:true,once:true});
const sim = createBossArenaSim('winter');
const renderer = new BossArenaRenderer(canvas);

const held = new Set();
let jumpPressed = false, dashPressed = false, slashPressed = false, watchPressed = false;

const combat = document.querySelector('#combat');
const guide = document.querySelector('#guide');
const failure = document.querySelector('#failure');
const narrationLabel = document.querySelector('#boss-voice');
const speech = new Audio();
const narrator = bossNarration(sim, speech, narrationLabel, () => {
  if (!storyLink || finished) return;
  finished = true;
  storyLink.finish(sfx.muted, sealedPhoto);
}, music, id => storyLink?.onLine?.(id));
let lastVoiceTime = performance.now();
function tickVoice(now) {
  narrator.tick(clamp((now-lastVoiceTime)/1000, 0, .2), document.hidden || guide.open);
  lastVoiceTime = now;
  if (!finished) requestAnimationFrame(tickVoice);
}
window.addEventListener('message', ({source, data}) => {
  if (finished || source !== printDemoFrame.contentWindow || printDemoLayer.hidden) return;
  if (data?.type === 'boss-focus') {
    // The proof is only the first shot. Wait for the second card to land,
    // then let the narrator finish c17 before releasing this frame.
    if (storyLink && data.state === 'end') {
      document.querySelector('#closePrintDemoBtn').hidden = true;
      sealedPhoto = typeof data.photo === 'string' && data.photo.startsWith('data:image/png;base64,')
        ? data.photo : undefined;
    }
    narrator.camera(data.state, data.step, data.final);
  } else if (data?.type === 'boss-retry-print') openRepoPrintTransitionDemo();
  else if (data?.type === 'boss-mute-toggle') toggleSound();
  else if (data?.type === 'boss-audio-ready') syncDuelMute();
  else if (data?.type === 'boss-audio-unlock') {
    music?.unlock();
    narrator.unlock();
  }
});
window.addEventListener('keydown', narrator.unlock);
window.addEventListener('pointerdown', narrator.unlock);
const opponent = document.querySelector('#opponent');
const stance = document.querySelector('#stance');
const health = document.querySelector('#health');
const healthFill = document.querySelector('#healthFill');
const meter = document.querySelector('#bossMeter');
const life = document.querySelector('#life');
const tactic = document.querySelector('#tactic');
const watchStatus = document.querySelector('#watchStatus');
const timepiece = document.querySelector('#timepiece');
const audioBtn = document.querySelector('#audioBtn');

// Measure the HUD only when it changes size. Leave room for the attack warning
// even between attacks so the narration stays still during a sentence.
function placeNarration() {
  if (combat.hidden) return;
  const rect = opponent.getBoundingClientRect();
  const reserve = innerHeight <= 540 ? 28 : 43;
  narrationLabel.style.setProperty('--voice-top', Math.ceil(Math.max(rect.bottom,
    meter.getBoundingClientRect().bottom + reserve) + 7) + 'px');
}
const voiceLayout = new ResizeObserver(placeNarration);
voiceLayout.observe(opponent);
voiceLayout.observe(combat);
window.addEventListener('resize', placeNarration);

// Compose the failed print once, using this attempt's sky and Sylvia's blink pose.
// Both pieces share one image space so the torn edges line up.
function drawFailedPrint(photo = null) {
  const card = document.querySelector('#brokenPhoto');
  const ctx = card.getContext('2d');
  ctx.setTransform(3, 0, 0, 3, 450, 246);
  ctx.clearRect(-150, -82, 300, 164);
  ctx.imageSmoothingQuality = 'high';
  ctx.save();
  ctx.rotate(-0.22);
  ctx.strokeStyle = '#f5cea375';
  ctx.lineWidth = 0.75;
  ctx.beginPath(); ctx.ellipse(0, 0, 126, 39, 0, 0, TAU); ctx.stroke();
  ctx.setLineDash([1, 5]);
  ctx.beginPath(); ctx.ellipse(0, 0, 131, 43, 0, 0, TAU); ctx.stroke();
  ctx.restore();
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * 3, side * 2);
    ctx.rotate(0.066 * side - 0.034);
    const edge = 74 * side;
    const paper = new Path2D(`M10 -55 L1 -32 7 -28 -4 -13 2 -14 -9 9 -3 8 -9 25 -5 32 -14 54 ${edge} 54 ${edge} -55 Z`);
    ctx.fillStyle = '#fff1d2';
    ctx.fill(paper); ctx.clip(paper);
    ctx.fillStyle = '#284161';
    ctx.fillRect(-69, -50, 138, 87);
    if (photo) {
      ctx.drawImage(photo, -69, -50, 138, 87);
    } else if (renderer.assets) {
      const sky = renderer.assets.skies[sim.season];
      ctx.save();
      ctx.beginPath(); ctx.rect(-69, -50, 138, 87); ctx.clip();
      ctx.drawImage(sky, -69, -50, 156, 88);
      renderer.drawSpriteFrame(ctx, renderer.assets.sylvia, 1, -23, 91, 1, 133);
      ctx.fillStyle = '#192e5526'; ctx.fillRect(-69, -50, 138, 87);
      ctx.restore();
    }
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#fff8df';
    ctx.stroke(paper);
    ctx.restore();
  }
  for (const [x, y, r] of [[-99, -29, 7], [-112, 39, 3], [84, -60, 3],
    [105, 4, 9], [89, 30, 3], [-11, -67, 4], [9, 50, 3], [-132, 7, 2]]) {
    drawStar(ctx, x, y, r, '#ffe6a6');
  }
}

function switchSeason(next) {
  if (sim.phase !== 1 && sim.phase !== 2) return;
  sim.events.length = 0;
  if (setArenaSeason(sim, next)) {
    renderer.ingestEvents(sim, false);
    playAudioForEvents();
  }
}

function clearInput() {
  held.clear();
  jumpPressed = dashPressed = slashPressed = watchPressed = false;
}
// The print iframe stops the combat loop while the camera keeps playing.
// Only the pause guide and the three retry screens suspend the same track.
function showDialog(dialog) {
  dialog.showModal();
  music?.setPaused(true);
}
function closeDialog(dialog) {
  dialog.close();
  music?.setPaused(guide.open || failure.open);
}
function pause() {
  if (sim.failed || !printDemoLayer.hidden || guide.open || loadingEl.isConnected) return;
  clearInput();
  showDialog(guide);
}
function resume() {
  closeDialog(guide);
  document.querySelector('#pauseBtn').blur();
  lastTime = performance.now();
  accumulator = 0;
  clearInput();
}
function syncDuelMute() {
  if (!printDemoLayer.hidden) printDemoFrame.contentWindow.postMessage({type:'boss-mute', muted:sfx.muted}, '*');
}
function toggleSound() {
  speech.muted = sfx.muted = !sfx.muted;
  music?.setMuted(sfx.muted);
  syncDuelMute();
  audioBtn.setAttribute('aria-pressed', String(!sfx.muted));
  audioBtn.querySelector('use').setAttribute('href', sfx.muted ? '#mute' : '#sound');
  if (!sfx.muted) sfx.chime();
}
function startPractice(phase) {
  resume();
  resetFight();
  if (phase > 1) jumpToPhase(sim, phase);
}
if (storyLink) {
  if (storyLink.muted) toggleSound();
  for (const button of document.querySelectorAll('#rage, #btnP3, #practiceDuel')) button.hidden = true;
  const home = document.querySelector('#returnTitle');
  if (home && storyLink.exit) {
    home.hidden = false;
    home.addEventListener('click', () => {
      if (finished) return;
      finished = true;
      closeDialog(guide);
      narrator.reset();
      cancelAnimationFrame(pendingFrame);
      closeRepoPrintTransitionDemo();
      storyLink.exit(sfx.muted);
    });
  }
}
document.querySelector('#pauseBtn').addEventListener('click', pause);
document.querySelector('#resume').addEventListener('click', resume);
document.querySelector('#restart').addEventListener('click', () => startPractice(1));
document.querySelector('#rage').addEventListener('click', () => startPractice(2));
document.querySelector('#btnP3').addEventListener('click', () => startPractice(3));
document.querySelector('#practiceDuel').addEventListener('click', () => {
  resume();
  narrator.reset();
  // A practice jump may leave the desk mid-animation. Free its GPU resources.
  jumpToPhase(sim, 1);
  if (renderer.desk && !renderer.deskLoading) renderer.releaseDesk();
  openRepoPrintTransitionDemo();
});
guide.addEventListener('cancel', event => { event.preventDefault(); resume(); });
audioBtn.addEventListener('click', toggleSound);
timepiece.addEventListener('click', () => { watchPressed = true; });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});

function writeText(node, value) {
  if (node.textContent !== value) node.textContent = value;
}

function combatCue() {
  const { boss, arenaSpikes: field } = sim;
  if (sim.failed) return '';
  if (field.state === 'warn') return `全域尖刺　${field.timer.toFixed(1)} 秒后升起 · 跳起击铃`;
  if (field.state === 'active') return `连续击铃　保持腾空 ${field.timer.toFixed(1)} 秒`;
  if (boss.ai === 'mirror_lock') return '镜像锁定　用 Shift 冲开';
  if (sim.groundSpikes.some(sp => sp.state === 'warn')) return '地刺将至　跳起或冲开';
  if (boss.ai === 'radial_charge') return boss.pendingRadialKind === 'icicle' ? '冰锥蓄力　发射后切夏' : '火球蓄力　发射后切冬';
  if (sim.radialProjectiles.length) {
    const ice = sim.radialProjectiles[0].kind === 'icicle';
    if (sim.season === (ice ? 'summer' : 'winter')) return ice ? '冰锥来袭　重新切入夏季' : '火球来袭　重新切入冬季';
    return ice ? '冰锥来袭　按 2 切夏融冰' : '火球来袭　按 4 切冬灭火';
  }
  if (boss.ai === 'enrage_roar') return '狂暴觉醒　小心双倍伤害';
  if (sim.bannerTimer > 0 && sim.phase === 1 && !sim.totalHitsTaken && sim.boss.hp === BOSS_MAX_HP && !sim.player.aerialChain) return '靠近后按 J 挥杖　小心碰撞';
  return '';
}

function syncCombat() {
  const { player: p, boss: b } = sim;
  const hp = Math.ceil(b.hp);
  if (meter.getAttribute('aria-valuenow') !== String(hp)) {
    meter.setAttribute('aria-valuenow', hp);
    healthFill.style.width = (100 * hp / b.maxHp) + '%';
    writeText(health, hp + ' / ' + b.maxHp);
    writeText(stance, b.enraged ? 'Ⅱ　狂暴' : 'Ⅰ　镜像');
    opponent.classList.toggle('enraged', b.enraged);
  }
  if (life.dataset.hp !== String(p.hp)) {
    life.dataset.hp = p.hp;
    life.setAttribute('aria-label', `希尔薇娅生命值 ${p.hp} / ${p.maxHp}`);
    Array.from(life.children).forEach((el, idx) => el.classList.toggle('on', idx < p.hp));
  }
  const counter = sim.radialProjectiles.length ? (sim.radialProjectiles[0].kind === 'icicle' ? 'summer' : 'winter') : '';
  for (const btn of seasonBtns) {
    const on = String(btn.dataset.season === sim.season);
    if (btn.getAttribute('aria-pressed') !== on) btn.setAttribute('aria-pressed', on);
    btn.classList.toggle('counter', btn.dataset.season === counter);
  }
  const slow = sim.watchActive > 0, cool = !slow && sim.watchCooldown > 0;
  timepiece.classList.toggle('slow', slow);
  timepiece.classList.toggle('cool', cool);
  writeText(watchStatus, slow ? `缓时 ${sim.watchActive.toFixed(1)}s` : cool ? `冷却 ${sim.watchCooldown.toFixed(1)}s` : '时之表');
  // Allow a bell launch to pass in front of the status area without hiding the actor.
  opponent.classList.toggle('clear', p.y < 245 && Math.abs(p.x - ARENA_W / 2) < 320);
  // A bell can launch Sylvia through the upper caption lane. Move the line
  // above the floor until she has descended, with hysteresis at the boundary.
  const lane = (innerHeight < 640 ? 378 : 332) + (narrationLabel.classList.contains('above-floor') ? 26 : 0);
  narrationLabel.classList.toggle('above-floor', p.y < lane && Math.abs(p.x - ARENA_W / 2) < 670);
  const cue = combatCue();
  writeText(tactic, cue);
  tactic.classList.toggle('alert', Boolean(cue) && !cue.startsWith('靠近'));
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyM' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (!e.repeat) toggleSound();
    e.preventDefault();
    return;
  }
  if (sim.failed || failure.open) {
    // A held jump or attack must not restart a failed print. The focused
    // button accepts a deliberate Enter or pointer click.
    if (e.repeat || e.code === 'Space') e.preventDefault();
    if (!e.repeat && (e.code === 'Enter' || e.code === 'NumpadEnter')) {
      e.preventDefault();
      restartButton.click();
    }
    return;
  }
  if (guide.open || !printDemoLayer.hidden) return;
  if (e.code === 'Escape') {
    if (!e.repeat) pause();
    e.preventDefault();
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  held.add(e.code);
  if (e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp') jumpPressed = true;
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyX') dashPressed = true;
  if (e.code === 'KeyJ') slashPressed = true;
  if (e.code === 'KeyK') watchPressed = true;
  if (e.code === 'Digit1') switchSeason('spring');
  else if (e.code === 'Digit2') switchSeason('summer');
  else if (e.code === 'Digit3') switchSeason('autumn');
  else if (e.code === 'Digit4') switchSeason('winter');
  else if (e.code === 'KeyR') switchSeason(nextSeason(sim));
});
window.addEventListener('keyup', (e) => held.delete(e.code));
window.addEventListener('blur', clearInput);
window.addEventListener('resize', () => {
  if (failure.open || guide.open) renderer.render(sim, 0);
});

for (const btn of seasonBtns) {
  btn.addEventListener('click', () => { if (btn.dataset.season) switchSeason(btn.dataset.season); });
}
function resetView() {
  window.arenaMeter?.reset();
  if (failure.open) closeDialog(failure);
  document.body.append(narrationLabel);
  clearInput();
  renderer.particles.length = renderer.flares.length = renderer.ghosts.length = 0;
  for (const season of SEASON_ORDER) renderer.weights[season] = Number(season === sim.season);
  accumulator = 0;
  lastTime = performance.now();
}
function resetFight(reprint = false) {
  if (reprint === true) narrator.retry();
  else narrator.reset();
  closeRepoPrintTransitionDemo();
  if (guide.open) resume();
  jumpToPhase(sim, 1);
  resetView();
}
failure.addEventListener('cancel', event => event.preventDefault());
window.addEventListener('message', event => {
  if (printDemoLayer.hidden || event.source !== printDemoFrame.contentWindow) return;
  const data = event.data;
  if (data?.type !== 'duel-failure' || failure.open) return;
  if (data.reason !== 'caught' && data.reason !== 'lost') return;
  clearInput();
  failure.classList.add('desk-failure');
  writeText(document.querySelector('#failureNote'), data.reason === 'caught'
    ? '你被拍进了底片。从第一拍重来。' : '三次失焦，底片作废。从第一拍重来。');
  restartButton.title = '从第一次躲拍重新试印 · Enter';
  const photo = data.photo instanceof ImageBitmap ? data.photo : null;
  drawFailedPrint(photo);
  photo?.close();
  narrationLabel.classList.remove('camera');
  failure.append(narrationLabel);
  showDialog(failure);
});
document.querySelector('#reprint').addEventListener('click', () => {
  if (failure.open && !printDemoLayer.hidden) {
    closeDialog(failure);
    document.body.append(narrationLabel);
    narrationLabel.classList.add('camera');
    clearInput();
    printDemoFrame.focus();
    printDemoFrame.contentWindow.postMessage({type: 'duel-retry'}, '*');
    sfx.shutter();
    return;
  }
  if (!sim.failed) return;
  if (sim.phase === 3) {
    narrator.retry();
    retryPalm(sim);
    resetView();
    renderer.render(sim, 0);
    syncHud();
  } else resetFight(true);
  sfx.shutter();
});
document.querySelector('#closePrintDemoBtn')?.addEventListener('click', resetFight);

function playAudioForEvents() {
  for (const ev of sim.events) {
    narrator.event(ev);
    if (ev.type === 'jump') sfx.tone(420, 0.09, 'sine', 0.045, 620);
    else if (ev.type === 'dash') sfx.tone(680, 0.11, 'triangle', 0.055, 320);
    else if (ev.type === 'slash') sfx.tone(760, 0.08, 'triangle', 0.05, 480);
    else if (ev.type === 'chime') sfx.chime(ev.chain);
    else if (ev.type === 'season') sfx.season(ev.season);
    else if (ev.type === 'watch_start') { sfx.tone(880, 0.5, 'sine', 0.05, 420); sfx.tone(1320, 0.3, 'triangle', 0.032, 880); }
    else if (ev.type === 'arena_spike_warn') sfx.tone(170, 0.55, 'sawtooth', 0.045, 330);
    else if (ev.type === 'arena_spike_erupt') { sfx.tone(120, 0.42, 'sawtooth', 0.08, 55); sfx.shatter(); }
    else if (ev.type === 'arena_spike_orb') sfx.tone(520, 0.09, 'square', 0.028, 260);
    else if (ev.type === 'arena_spike_end') sfx.tone(520, 0.28, 'sine', 0.04, 250);
    else if (ev.type === 'boss_lock') sfx.shutter();
    else if (ev.type === 'boss_hit') {
      sfx.tone(ev.source === 'melee' ? 520 : 660, 0.07, 'square', 0.035, 320);
    } else if (ev.type === 'spike_erupt') sfx.tone(170, 0.14, 'sawtooth', 0.055, 92);
    else if (ev.type === 'boss_enrage') { sfx.shatter(); sfx.tone(140, 0.48, 'sawtooth', 0.08, 60); }
    else if (ev.type === 'radial_cast') sfx.tone(ev.kind === 'fireball' ? 280 : 840, 0.22, 'triangle', 0.065, ev.kind === 'fireball' ? 140 : 1240);
    else if (ev.type === 'radial_cleared') sfx.chime(4);
    else if (ev.type === 'boss_dead') sfx.tone(160, 0.45, 'sawtooth', 0.07, 52);
    else if (ev.type === 'paper_light') {
      sfx.tone(392, 1.4, 'sine', .052, 784);
      sfx.tone(587, 1.8, 'triangle', .034, 880);
    }
    else if (ev.type === 'deskside_reveal') {
      clearInput();
      sfx.tone(174, 2.3, 'triangle', .071, 62);
      sfx.tone(131, 2.8, 'sine', .08, 55);
    }
    else if (ev.type === 'palm_aim_lock') sfx.shutter();
    else if (ev.type === 'palm_slam_impact') { sfx.tone(110, 0.34, 'sawtooth', 0.09, 42); if (ev.dodged) sfx.chime(5); }
    else if (ev.type === 'handprint_appear') sfx.tone(240, 0.45, 'triangle', 0.05, 440);
    else if (ev.type === 'handprint_bright') sfx.playPrintComplete();
    else if (ev.type === 'launch_print_demo') { sfx.playPrintStart(2.2); openRepoPrintTransitionDemo(); }
    else if (ev.type === 'player_hit') sfx.tone(240, 0.16, 'sawtooth', 0.06, 110);
    else if (ev.type === 'print_failed') {
      sfx.tone(523.25, 0.54, 'sine', 0.075, 261.63);
      sfx.tone(392, 0.72, 'sine', 0.055, 196);
    }
    else if (ev.type === 'victory') sfx.playPrintComplete();
  }
}

const subtitle = document.querySelector('#subtitle');
const speaker = subtitle.querySelector('b'), line = subtitle.querySelector('p');
const palmHud = document.querySelector('#palmHud');
const countLabel = palmHud.querySelector('b'), prompt = palmHud.querySelector('strong');
const marks = [...palmHud.querySelectorAll('#marks i')];
const clock = palmHud.querySelector('.timer i');
const restartButton = document.querySelector('#reprint');

function syncDesk() {
  const {ai, stateTimer: t} = sim.boss;
  const pan = ai === 'pan_to_deskside';
  const light = ai === 'paper_light';
  const voice = pan && !sim.retryingPalm && t > .92 && t < 3.99;
  const exit = ai === 'return_to_2d' || ai === 'handprint_glow';
  subtitle.hidden = !(light || voice || exit);
  if (!subtitle.hidden) {
    subtitle.classList.toggle('dark', voice);
    writeText(speaker, voice ? '暗黑希尔薇娅' : '希尔薇娅');
    writeText(line, light ? '蓝图又亮了……我能回去了？' :
      voice ? '你打散的，\n只是我留在纸上的影子。' : '光从掌印里透过来了……就是现在！');
    const fade = light ? Math.min(t/.28, (PAPER_LIGHT-t)/.36)
      : voice ? Math.min((t-.92)/.32, (3.99-t)/.38)
      : ai === 'return_to_2d' ? t/.55 : 1 - sim.handprintGlow*1.65;
    subtitle.style.opacity = easePalm(fade);
  }
  const pre = pan && (sim.retryingPalm || t >= 4);
  palmHud.hidden = !(pre || ai === 'palm_slam_3d');
  if (palmHud.hidden) return;
  const stage = sim.palmStage;
  if (palmHud.dataset.step !== stage) palmHud.dataset.step = stage;
  const n = Math.min(PALM_DODGES_REQUIRED, sim.palmDodges + Number(stage !== 'rearm'));
  writeText(countLabel, '掌下脱险  /  0' + n);
  marks.forEach((mark,i) => mark.classList.toggle('lit', i < sim.palmDodges));
  writeText(prompt, stage === 'lock' ? '快，冲出白框！'
    : stage === 'aim' ? '等她锁定……' : stage === 'rearm' ? '躲开了，准备下一掌'
    : stage === 'dodged' ? '掌印显现' : '连续躲开三掌');
  const remaining = stage === 'idle' ? 1 : sim.palmTimer /
    ({ aim:1.25, lock:.52, rearm:1.05, dodged:.95 }[stage] || 1);
  clock.style.transform = 'scaleX(' + clamp(remaining, 0, 1) + ')';
}

function syncHud() {
  const fighting = sim.phase === 1 || sim.phase === 2;
  if (combat.hidden === fighting) combat.hidden = !fighting;
  if (fighting) syncCombat();
  if (sim.phase === 3 && !sim.failed) syncDesk();
  else {
    if (!subtitle.hidden) subtitle.hidden = true;
    if (!palmHud.hidden) palmHud.hidden = true;
  }
  if (sim.failed && !failure.open) {
    clearInput();
    const desk = sim.phase === 3;
    failure.classList.toggle('desk-failure', desk);
    writeText(document.querySelector('#failureNote'), desk
      ? '底片还在。回到第一掌落下前。' : '影像消散了，底片还在。');
    restartButton.title = desk ? '从第一掌前重新试印 · Enter' : '从第三关开头重新试印 · Enter';
    drawFailedPrint();
    failure.append(narrationLabel);
    showDialog(failure);
  }
}

let lastTime = performance.now(), accumulator = 0, pendingFrame = 0;
function loop(now) {
  if (!printDemoLayer.hidden) return;
  if (guide.open || failure.open) {
    window.arenaMeter?.reset();
    lastTime = now;
    pendingFrame = requestAnimationFrame(loop);
    return;
  }
  if (sim.phase === 3 && !sim.handprintVisible) renderer.prepareDesk();
  const frameDt = clamp((now - lastTime) / 1000, 0, 0.05);
  // Hold the paper at the end of the projection if the 3D rig needs
  // extra time. Neither the camera move nor a lock window can run unseen.
  if (sim.boss.ai === 'paper_light' && sim.boss.stateTimer >= PAPER_LIGHT - .1 && renderer.deskLoading) {
    lastTime = now;
    pendingFrame = requestAnimationFrame(loop);
    return;
  }
  lastTime = now; accumulator += frameDt;
  while (!sim.failed && accumulator >= BOSS_STEP) {
    const input = {
      left: held.has('KeyA') || held.has('ArrowLeft'),
      right: held.has('KeyD') || held.has('ArrowRight'),
      up: held.has('KeyW') || held.has('ArrowUp'),
      down: held.has('KeyS') || held.has('ArrowDown'),
      jumpHeld: held.has('Space') || held.has('KeyW') || held.has('ArrowUp'),
      jumpPressed, dashPressed, slashPressed, watchPressed,
    };
    jumpPressed = false; dashPressed = false; slashPressed = false; watchPressed = false;
    stepBossArenaSim(sim, input, BOSS_STEP);
    renderer.ingestEvents(sim);
    playAudioForEvents();
    // The print page owns rendering until resetFight closes it.
    if (!printDemoLayer.hidden) return;
    accumulator -= BOSS_STEP;
  }
  renderer.render(sim, frameDt);
  syncHud();
  window.arenaMeter?.sample(now, renderer.deskSurface.hidden ? canvas : renderer.deskSurface);
  pendingFrame = requestAnimationFrame(loop);
}

// The self-contained print frame can share this context and the mute switch.
window.getArenaAudio = () => sfx;
async function startArena() {
  try {
    await renderer.load();
  } catch (err) {
    if (storyLink) return storyLink.failed(err);
    console.warn(err);
  }
  loadingEl.remove();
  storyLink?.ready();
  requestAnimationFrame(tickVoice);
  const query = new URLSearchParams(location.search);
  const startAt = storyLink?.startAt;
  if (startAt === 'duel' || query.get('duel') === '1') return openRepoPrintTransitionDemo();
  else if (startAt === 'palm' || query.get('palm') === '1') jumpToPhase(sim, 3);
  lastTime = performance.now();
  pendingFrame = requestAnimationFrame(loop);
}

sfx.prime();
startArena();

// Lightweight hook for automated checks (no effect on normal play).
window.__B2D_DEBUG__ = {
  sim, renderer, ARENA_PLATFORMS,
  step: stepBossArenaSim, damageBoss, hurtPlayer, fireRadialBarrage,
  spawnGroundSpikesUnderPlayer, setArenaSeason, jumpToPhase, resetFight, retryPalm,
  findTargetBell, hitBell, computeFlightTime, computeBellImpulse,
  activateWatch, startArenaSpikes, stepArenaSpikes, fireArenaSpikeOrbs,
  createBossArenaSim,
  syncHud,
  get phase() { return sim.phase; },
};
