// Third chapter, part 2. Three strikes from feat/third-need-QTE-fix (26e11c8).

function easePalm(t) {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
}

const PALM_DODGES_REQUIRED = 3;
const MIRROR_BREAK = 1.32, PAPER_LIGHT = 2.7;
const REVEAL_TIME = 4.5, RETRY_TIME = 2.25;

function freshDeskState() {
  return {
    camera3D: 0, bossDead: false, bossDeathProgress: 0, deskPan: 0, deskEntry: null, retryingPalm: false,
    palmStage: 'idle', palmTimer: 0, palmDodges: 0, palmTargetX: CENTER_ZONE.centerX, palmHeight: 1, palmHalfWidth: 158,
    handprintVisible: false, handprintX: CENTER_ZONE.centerX, handprintGlow: 0, printDemoLaunched: false,
  };
}

// The last blow destroys the image only. Keep both characters at their
// actual contact points while Sylvia finishes her swing and lands.
function beginMirrorBreak(sim) {
  sim.phase = 3;
  sim.bossOrbs.length = sim.groundSpikes.length = sim.radialProjectiles.length = 0;
  sim.watchActive = sim.watchCooldown = 0;
  sim.arenaSpikes = { state: 'idle', timer: 0 };
  sim.bossDead = true;
  Object.assign(sim.boss, { hp: 0, ai: 'boss_dying', stateTimer: 0, vx: 0, vy: 0 });
  Object.assign(sim.player, {
    vx: 0, vy: Math.max(0, sim.player.vy), invuln: 0, dashTicks: 0,
    bounce: 0, slashHitBell: true, slashHandledSwing: true,
  });
  sim.bufferedJump = sim.bufferedDash = sim.bufferedAttack = 0;
  sim.events.push({ type: 'boss_dead' });
  setBanner(sim, '', 0);
}

// This checkpoint belongs to the desk, never to a particular impact.
// Capture only the data that survives a reprint. All input buffers, pose,
// rings, physics and palm state come from the same defaults on every try.
function enterDesk(sim, retry = false) {
  const p = sim.player;
  const entry = sim.deskEntry ??= {
    x: p.x, face: p.face, season: sim.season, hp: p.hp,
  };
  sim.failed = false;
  sim.retryingPalm = retry;
  sim.season = entry.season;
  Object.assign(p, makePlayer(entry.x, FLOOR_Y), { face: entry.face, hp: entry.hp });
  sim.bells = makeBells();
  sim.boss.ai = 'pan_to_deskside';
  sim.boss.stateTimer = 0;
  sim.camera3D = 1;
  sim.deskPan = retry ? .84 : 0;
  sim.palmStage = 'idle';
  sim.palmTimer = sim.palmDodges = 0;
  sim.palmTargetX = entry.x;
  sim.palmHeight = 1;
  sim.handprintVisible = sim.printDemoLaunched = false;
  sim.handprintGlow = 0;
  sim.handprintX = CENTER_ZONE.centerX;
  sim.hitstop = sim.shake = sim.screenFlash = 0;
  sim.bufferedJump = sim.bufferedDash = sim.bufferedAttack = 0;
  sim.callouts.length = 0;
  sim.events.push({ type: 'deskside_reveal' });
}

function retryPalm(sim) {
  if (sim.phase !== 3 || !sim.failed || !sim.deskEntry) return;
  sim.events.length = 0;
  enterDesk(sim, true);
}

function triggerHandprintReturn(sim) {
  if (sim.phase !== 3 || sim.boss.ai !== 'handprint_glow') return false;
  sim.boss.ai = 'launch_print_demo';
  sim.boss.stateTimer = 0;
  sim.printDemoLaunched = true;
  sim.phase = 'victory';
  sim.screenFlash = 1.0;
  sim.screenFlashColor = '#ffffff';
  sim.events.push({ type: 'launch_print_demo' });
  sim.events.push({ type: 'victory' });
  return true;
}

function beginPalmAim(sim) {
  sim.palmStage = 'aim';
  sim.palmTimer = 1.25;
  sim.palmHeight = .78;
  sim.player.airDash = 1;
}

// The live paper becomes the texture on the desk under the 3D camera.
function stepPalmSequence(sim, dt) {
  const b = sim.boss, p = sim.player;
  b.stateTimer += dt;
  if (b.ai === 'boss_dying') {
    sim.bossDeathProgress = clamp(b.stateTimer / MIRROR_BREAK, 0, 1);
    if (b.stateTimer >= MIRROR_BREAK) {
      b.ai = 'paper_light'; b.stateTimer = 0;
      sim.events.push({ type: 'paper_light' });
    }
    return;
  }
  if (b.ai === 'paper_light') {
    if (b.stateTimer >= PAPER_LIGHT) enterDesk(sim);
    return;
  }
  if (b.ai === 'pan_to_deskside') {
    const duration = sim.retryingPalm ? RETRY_TIME : REVEAL_TIME;
    sim.deskPan = sim.retryingPalm
      ? .84 + .16 * clamp(b.stateTimer / 1.3, 0, 1)
      : clamp(b.stateTimer / 3.42, 0, 1);
    sim.palmHeight = 1 - .22 * easePalm(b.stateTimer - duration + 1);
    if (b.stateTimer >= duration) {
      b.ai = 'palm_slam_3d'; b.stateTimer = 0;
      beginPalmAim(sim);
    }
    return;
  }
  if (b.ai === 'palm_slam_3d') {
    sim.camera3D = 1; sim.deskPan = 1; sim.palmTimer -= dt;
    if (sim.palmStage === 'aim') {
      const target = clamp(p.x, sim.palmHalfWidth + 8, ARENA_W - sim.palmHalfWidth - 8);
      sim.palmTargetX += (target - sim.palmTargetX) * Math.min(1, dt * 4.4);
      sim.palmHeight = 0.78 - easePalm(1 - sim.palmTimer / 1.25) * 0.18;
      if (sim.palmTimer <= 0) {
        sim.palmStage = 'lock'; sim.palmTimer = 0.52; sim.palmHeight = 0.6;
        sim.events.push({ type: 'palm_aim_lock', x: sim.palmTargetX });
      }
    } else if (sim.palmStage === 'lock') {
      const k = clamp(1 - sim.palmTimer / 0.52, 0, 1);
      // Draw back during the existing lock window, then accelerate into contact.
      sim.palmHeight = k < 0.55 ? 0.6 + 0.1 * easePalm(k / 0.55)
        : 0.7 * (1 - ((k - 0.55) / 0.45) ** 2);
      if (sim.palmTimer <= 0) {
        sim.palmHeight = 0;
        const hit = Math.abs(p.x - sim.palmTargetX) <= sim.palmHalfWidth;
        sim.shake = 0.72; sim.screenFlash = 0.42;
        sim.screenFlashColor = hit ? '#ff3a6e' : '#a8f8ff';
        sim.events.push({ type: 'palm_slam_impact', x: sim.palmTargetX, dodged: !hit });
        if (hit) {
          sim.totalHitsTaken++;
          sim.palmStage = 'missed';
          sim.palmTimer = 0;
          sim.failed = true;
          sim.events.push({ type: 'print_failed' });
        } else {
          sim.palmDodges++;
          const last = sim.palmDodges === PALM_DODGES_REQUIRED;
          sim.palmStage = last ? 'dodged' : 'rearm';
          sim.palmTimer = last ? .95 : 1.05;
          if (last) sim.handprintX = sim.palmTargetX;
        }
      }
    } else if (sim.palmStage === 'rearm') {
      // Keep the palm in contact for 140 ms, then lift before retargeting.
      sim.palmHeight = 0.78 * easePalm((1.05 - sim.palmTimer - 0.14) / (1.05 - 0.14));
      if (sim.palmTimer <= 0) beginPalmAim(sim);
    } else if (sim.palmStage === 'dodged') {
      sim.palmHeight = easePalm((0.95 - sim.palmTimer - 0.14) / 0.72);
      if (sim.palmTimer <= 0) {
        b.ai = 'return_to_2d'; b.stateTimer = 0;
        sim.handprintVisible = true; sim.handprintGlow = 0;
        sim.events.push({ type: 'handprint_appear', x: sim.handprintX });
      }
    }
    return;
  }
  if (b.ai === 'return_to_2d') {
    sim.camera3D = clamp(1 - b.stateTimer / 0.95, 0, 1);
    if (b.stateTimer >= 0.95) {
      sim.camera3D = 0; b.ai = 'handprint_glow'; b.stateTimer = 0;
      sim.handprintVisible = true; sim.handprintGlow = 0;
    }
    return;
  }
  if (b.ai === 'handprint_glow') {
    sim.camera3D = 0;
    const prevGlow = sim.handprintGlow;
    sim.handprintGlow = clamp((b.stateTimer - 0.55) / 2.2, 0, 1);
    if (prevGlow < 0.72 && sim.handprintGlow >= 0.72) sim.events.push({ type: 'handprint_bright' });
    if (b.stateTimer >= 2.95) triggerHandprintReturn(sim);
  }
}
