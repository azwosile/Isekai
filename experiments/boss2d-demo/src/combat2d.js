// Third chapter, part 1. The v2 mirror battle ends at beginMirrorBreak(sim).

const PROF = {
  speed: 486, accel: 8510, brake: 12500, reverse: 16800,
  air: 6650, airStop: 6350, up: 1085, gravity: 3260,
  fall: 1.46, cut: 405, dash: 1520, ticks: 17, cd: 0.3,
};

const ARENA_W = 1440, ARENA_H = 810, FLOOR_Y = 660, BOSS_STEP = 1 / 120, SWING_DURATION = 0.188;
const LEFT_ZONE = { minX: 360, maxX: 620, centerX: 490 };
const CENTER_ZONE = { minX: 620, maxX: 920, centerX: 770 };
const RIGHT_ZONE = { minX: 920, maxX: 1140, centerX: 1030 };

// Boss HP is counted in hits: each J wand strike deals 1 hit.
// Phase 2 starts at half (8), and Phase 3 only after 16 hits.
const BOSS_MAX_HP = 16;
const BOSS_ENRAGE_RATIO = 0.5;
const PLAYER_MELEE_DAMAGE = 1;
// ---- Round 5: player watch (time slow) + enraged arena-wide spike skill ----
const WATCH_DURATION = 3.0;        // real seconds the slow stays active
const WATCH_COOLDOWN = 18.0;       // seconds from activation until the next use
const WATCH_TIME_SCALE = 0.6;      // boss movement / boss skills / projectiles run at 60% time
const ARENA_SPIKE_WARN = 2.0;      // telegraph before the spike bed erupts
const ARENA_SPIKE_DURATION = 3.0;  // spike (damaging) state lasts exactly 3 seconds
const ARENA_SPIKE_RECOVER = 0.5;   // boss recovery pose after the spikes retract
const ARENA_SPIKE_INTERVAL = 15.5; // boss-time seconds from one cast start to the next availability
const ARENA_SPIKE_FIRST_DELAY = 2.7; // leave the first post-opener slot for a radial barrage
const ARENA_SPIKE_HEIGHT = 86;     // collision spike height above a platform top
// Round 8/10: while channeling arena spikes the boss also fires 3-spread auxiliary orbs.
// Round 10: only TWO volleys of three orbs — at cast time 2.0s (eruption) and 4.0s (+2s).
const ARENA_SPIKE_ORB_FIRST = ARENA_SPIKE_WARN;
const ARENA_SPIKE_ORB_INTERVAL = 2.0;
const ARENA_SPIKE_ORB_VOLLEYS = 2;
// Round 6 spacing rules: no long-range orb cast while the horizontal gap is below 1/3 map width;
// outside mirror_lunge the boss keeps a personal-space standoff (hysteresis band ±20px).
const ORB_CAST_MIN_RANGE = ARENA_W / 3; // 480px (left→right map length / 3)
// Round 9: widen the enraged 3-orb fan so the player can fit between the orbs.
// 0.24 rad gave only ~21px of clear gap at a 250px distance (smaller than the player's
// 32px hit width); 0.42 rad gives ~71px of clear gap at the same distance.
const ENRAGED_ORB_SPREAD = 0.42;
const BOSS_STANDOFF = 230;
const BOSS_STANDOFF_BAND = 20;
// Enemy hit radius in level2(1).html: hypot(p.x + face*46 - enemy.x, p.y - 44 - enemy.y) <= enemy.radius + 78.
// The dark Sylvia boss uses radius 46 (cf. the level2 prism shield spirit's radius 44).
const BOSS_HIT_RADIUS = 46;
const RADIAL_BARRAGE_SPEED = 335; // intentionally slower than player run speed (486)
const WALL_CORNER_MARGIN = 235;
const PLAYER_HALF_W = 20, BOSS_HALF_W = 28, BOSS_H = 92;

// The old ice-bridge gap is gone: the bottom is now one continuous stone floor,
// drawn with the gouache ruins-island art from the season corridor branch.
// visualType maps to RUINS_CUTS: 0 = big three-arch island, 1 / 2 = two floating ledges.
const ARENA_PLATFORMS = [
  { id: 'floor', x: 40, y: FLOOR_Y, w: 1360, kind: 'stone', visualType: 0 },
  { id: 'mid-left', x: 245, y: 485, w: 220, kind: 'ledge', visualType: 1 },
  { id: 'mid-right', x: 975, y: 485, w: 220, kind: 'ledge', visualType: 2 },
];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const mix = (a, b, t) => a + (b - a) * t;
const approach = (v, target, delta) => v + clamp(target - v, -delta, delta);

// ---- season-course.ts player / bell engine helpers (ported 1:1 from the repo) ----
// Same buffer lengths as the SeasonInput fields (bufferedJump / bufferedDash / bufferedAttack = 0.158s).
const BUFFER_JUMP = 0.125, BUFFER_DASH = 0.125, BUFFER_ATTACK = 0.158;
// Repo season-course.ts computeFlightTime(): flight time of the bell "bounce" arc
// (rise gravity 3300, apex slow zone <124 at 2240, fall gravity 3900).
function computeFlightTime(rise, startY, targetY) {
  const vy0 = Math.sqrt(2 * 3300 * rise);
  const tFastUp = Math.max(0, (vy0 - 124) / 3300);
  const hFastUp = Math.max(0, (vy0 * vy0 - 124 * 124) / 6600);
  const tApex = 124 / 2240;
  const hApex = (124 * 124) / 4480;
  const apexY = startY - hFastUp - hApex;
  const drop = Math.max(0, targetY - apexY);
  if (drop <= hApex) return tFastUp + tApex + Math.sqrt((2 * drop) / 2240);
  const rem = drop - hApex;
  const tFastDown = (Math.sqrt(124 * 124 + 2 * 3900 * rem) - 124) / 3900;
  return tFastUp + 2 * tApex + tFastDown;
}
// Repo computeBellImpulse(): horizontal launch speed from the swing direction + target landing X.
function computeBellImpulse(bell, rise, playerX, playerY, dir) {
  if (dir < 0) return bell.speed * 0.92;
  const t = computeFlightTime(rise, playerY, bell.targetY);
  return clamp((bell.targetX - playerX) / Math.max(0.28, t), bell.speed * 0.65, bell.speed * 1.44);
}
// Repo findTargetBell(): elliptical aim-assist window around the player. Boss-arena bells
// are always active (no season gate), everything else is identical.
function findTargetBell(sim, axis, down, wide = false) {
  const p = sim.player;
  let nearest = null;
  let score = Infinity;
  const plunge = down && !p.onGround;
  for (const b of sim.bells) {
    const dx = b.x - p.x;
    const dy = b.y - p.y + 46;
    // Round 10: every bell can be struck repeatedly while airborne. Only the bell's own
    // short hit-lock (0.34s) gates successive hits; p.usedBell no longer excludes a bell.
    if (Math.abs(dx) > 205 || b.lock > 0) continue;
    if (plunge) {
      if (dy < -28 || dy > 240 || Math.abs(dx) > 148) continue;
      const dist = (dx / 148) ** 2 + ((dy - 44) / 198) ** 2;
      if (dist <= 1 && dist < score) { nearest = b; score = dist; }
      continue;
    }
    const past = axis !== 0 && dx * axis < 0;
    const rx = wide ? 188 : past ? 134 : 168;
    const ry = wide ? (dy > 0 ? 226 : 192) : dy > 0 ? (!p.onGround ? 216 : 174) : 174;
    const dist = (dx / rx) ** 2 + (dy / ry) ** 2;
    if (dist <= 1 && dist < score) { nearest = b; score = dist; }
  }
  return nearest;
}

function makeBells() {
  return [
    // height / speed / targetX / targetY are the repo SeasonBell launch parameters.
    // Winter → (holding →) the centre bell; centre → (holding →) the right bell;
    // right vine bell → (holding ←) leaps back to the left floating ledge.
    { id: 0, x: LEFT_ZONE.centerX, y: 312, radius: 36, zone: 'left', kind: 'winter', height: 200, speed: 540, targetX: CENTER_ZONE.centerX, targetY: 264, lock: 0, lit: false, ring: 0, kick: 0, hitDir: 1 },
    { id: 1, x: CENTER_ZONE.centerX, y: 264, radius: 36, zone: 'center', kind: 'autumn', height: 150, speed: 540, targetX: RIGHT_ZONE.centerX, targetY: 312, lock: 0, lit: false, ring: 0, kick: 0, hitDir: 1 },
    { id: 2, x: RIGHT_ZONE.centerX, y: 312, radius: 36, zone: 'right', kind: 'vine', height: 220, speed: 650, targetX: 360, targetY: 485, lock: 0, lit: false, ring: 0, kick: 0, hitDir: 1 },
  ];
}

function makePlayer(x = 220, y = FLOOR_Y) {
  return {
    x, y, vx: 0, vy: 0, face: 1, onGround: true,
    // Repo SeasonPlayer fields: grace (coyote), dash ticks/dir/CD, strike/slashCD, swing parity, aim.
    grace: 0.112, dashTicks: 0, dashDir: 1, dashCd: 0, airDash: 1,
    slashTimer: 0, slashDown: false, slashHitBell: false, slashCd: 0, swing: 0, aim: 0,
    prevSwing: 0, slashHandledSwing: false,
    bounce: 0, boost: 0, usedBell: -1, land: 0, refresh: 0,
    invuln: 0, hp: 5, maxHp: 5, aerialChain: 0, runClock: 0,
  };
}

function makeBoss(enraged = false) {
  return {
    x: 920, y: FLOOR_Y, vx: 0, vy: 0, face: -1, onGround: true,
    hp: enraged ? BOSS_MAX_HP * BOSS_ENRAGE_RATIO : BOSS_MAX_HP,
    maxHp: BOSS_MAX_HP,
    enraged,
    ai: 'chase', stateTimer: 0,
    lockTargetX: 490, lockTargetY: FLOOR_Y,
    attackCooldown: enraged ? 0.9 : 1.35,
    radialCooldown: 1.4,
    jumpCooldown: 0.8,
    lastRadialKind: 'fireball',
    pendingRadialKind: 'fireball',
    hitFlash: 0,
    afterimages: [],
    attackSeq: 0,
    arenaSpikeCooldown: enraged ? ARENA_SPIKE_FIRST_DELAY : 0,
  };
}

function isPlayerInWallCorner(sim) {
  return sim.player.x <= WALL_CORNER_MARGIN || sim.player.x >= ARENA_W - WALL_CORNER_MARGIN;
}

function pickRadialElementForSeason(sim) {
  if (sim.season === 'summer') return 'fireball';
  if (sim.season === 'winter') return 'icicle';
  return sim.boss.lastRadialKind === 'fireball' ? 'icicle' : 'fireball';
}

function isPlatformSolid(sim, p) {
  return true;
}

function clearRadialBySeason(sim, season) {
  if (season !== 'summer' && season !== 'winter') return 0;
  const targetKind = season === 'summer' ? 'icicle' : 'fireball';
  let cleared = 0;
  const kept = [];
  for (const proj of sim.radialProjectiles) {
    if (proj.kind === targetKind) cleared++;
    else kept.push(proj);
  }
  if (cleared > 0) {
    sim.radialProjectiles = kept;
    sim.events.push({ type: 'radial_cleared', kind: targetKind, count: cleared });
    addCallout(
      sim,
      sim.player.x,
      sim.player.y - 108,
      targetKind === 'icicle' ? '夏·融灭冰锥!' : '冬·熄灭火球!',
      targetKind === 'icicle' ? '#ffe994' : '#a8f2ff',
    );
  }
  return cleared;
}

function setArenaSeason(sim, next) {
  if (sim.failed || sim.bossDead || sim.season === next) return false;
  sim.season = next;
  sim.seasonFlash = 0.45;
  sim.events.push({ type: 'season', season: next });
  clearRadialBySeason(sim, next);
  return true;
}

function nextSeason(sim) {
  const next = SEASON_ORDER[(SEASON_ORDER.indexOf(sim.season) + 1) % SEASON_ORDER.length];
  return next;
}

function damageBoss(sim, amount, source) {
  const b = sim.boss;
  if (sim.phase !== 1 && sim.phase !== 2) return;
  if (sim.failed || b.ai === 'enrage_roar') return;

  b.hp = Math.max(0, b.hp - amount);
  b.hitFlash = 0.16;
  sim.events.push({ type: 'boss_hit', damage: amount, x: b.x, y: b.y - 52, source });

  sim.hitstop = 0.036;
  sim.shake = Math.max(sim.shake, 0.14);
  addCallout(sim, b.x, b.y - 117, `−${amount}`, '#fff0a6');

  if (sim.phase === 1 && b.hp > 0 && b.hp <= b.maxHp * BOSS_ENRAGE_RATIO) {
    sim.phase = 2;
    b.enraged = true;
    b.ai = 'enrage_roar';
    b.stateTimer = 0;
    b.vx = 0; b.vy = 0;
    b.attackCooldown = 0.85;
    b.radialCooldown = 1.1;
    b.arenaSpikeCooldown = ARENA_SPIKE_FIRST_DELAY;
    sim.hitstop = 0.1;
    sim.shake = 0.52;
    sim.screenFlash = 0.42;
    sim.screenFlashColor = '#ff427c';
    addCallout(sim, b.x, b.y - 135, '狂暴模式!', '#ff5c94');
    sim.events.push({ type: 'boss_enrage' });
    setBanner(sim, '暗黑体进入二阶段狂暴模式！移速/伤害提升 · 切 2夏 消冰锥、切 4冬 灭火球！', 4.0);
    return;
  }

  if (b.hp <= 0) {
    sim.hitstop = 0.12;
    sim.shake = 0.56;
    sim.screenFlash = 0.5;
    sim.screenFlashColor = '#ff84be';
    beginMirrorBreak(sim);
  }
}

function hurtPlayer(sim, pushDir, damage) {
  const p = sim.player;
  if (sim.failed || p.invuln > 0 || (sim.phase !== 1 && sim.phase !== 2)) return;
  const dmg = damage ?? (sim.boss.enraged ? 2 : 1);
  p.hp = Math.max(0, p.hp - dmg);
  sim.totalHitsTaken++;
  p.invuln = 1.15;
  p.vx = pushDir * 350;
  p.vy = -410;
  p.onGround = false;
  // Boss-fight hurt: drop the repo bell-bounce / dash state so knockback is a plain hit.
  p.bounce = 0; p.dashTicks = 0;
  sim.hitstop = 0.05;
  sim.shake = 0.34;
  sim.screenFlash = 0.24;
  sim.screenFlashColor = '#ff4b78';
  addCallout(sim, p.x, p.y - 98, dmg >= 2 ? `-${dmg} 狂暴重击` : `-${dmg}`, '#ff94b6');
  sim.events.push({ type: 'player_hit', hp: p.hp, damage: dmg });
  if (p.hp === 0) {
    sim.failed = true;
    // The final frame stays on the paper. Avoid freezing a full-screen hit flash.
    sim.screenFlash = 0;
    sim.shake = 0;
    sim.events.push({ type: 'print_failed' });
  }
}

// Touching the boss body itself hurts the player (in addition to her attacks).
// Uses the same invulnerability window as every other hit source.
function checkBossBodyContact(sim) {
  const p = sim.player, b = sim.boss;
  if (sim.phase !== 1 && sim.phase !== 2) return;
  if (sim.failed) return;
  const overlapX = Math.abs(p.x - b.x) < BOSS_HALF_W + PLAYER_HALF_W - 6;
  const overlapY = p.y > b.y - BOSS_H + 10 && p.y - 74 < b.y - 4;
  if (overlapX && overlapY) {
    hurtPlayer(sim, p.x < b.x ? -1 : 1);
    sim.events.push({ type: 'boss_contact', x: p.x, y: p.y - 42 });
  }
}

// Player watch skill (K): 3s of time-slow on the boss side, 18s cooldown from activation.
// Only boss AI / boss projectiles are scaled — ground spikes always tick with real dt.
function activateWatch(sim) {
  if (sim.phase !== 1 && sim.phase !== 2) return false;
  if (sim.failed) return false;
  if (sim.watchActive > 0 || sim.watchCooldown > 0) return false;
  sim.watchActive = WATCH_DURATION;
  sim.watchCooldown = WATCH_COOLDOWN;
  sim.events.push({ type: 'watch_start' });
  addCallout(sim, sim.player.x, sim.player.y - 120, '时之表 · 缓时 3s！', '#a6f4ff');
  return true;
}

// Enraged phase-2 new skill: spikes on EVERY standable platform (floor + both ledges).
function startArenaSpikes(sim) {
  sim.arenaSpikes.state = 'warn';
  sim.arenaSpikes.timer = ARENA_SPIKE_WARN;
  sim.events.push({ type: 'arena_spike_warn' });
  addCallout(sim, sim.boss.x, sim.boss.y - 132, '全域尖刺', '#ffe6a4');
  setBanner(sim, '狂暴新招 · 全域尖刺！所有平台都会冒刺——借风铃腾空躲避，Boss 还会发射辅助光球！', 2.8);
}

// Round 8 auxiliary attack: aimed 3-spread bossOrbs (same stats & spread as enraged ranged_cast).
// These are ordinary bossOrbs: the watch slows their flight like any boss projectile, while
// the arena spike field itself stays on real time.
function fireArenaSpikeOrbs(sim) {
  const b = sim.boss, p = sim.player;
  const baseAng = Math.atan2(p.y - 42 - (b.y - 48), p.x - b.x);
  b.face = p.x >= b.x ? 1 : -1;
  const spreads = [-ENRAGED_ORB_SPREAD, 0, ENRAGED_ORB_SPREAD];
  const orbSpeed = 590, dmg = b.enraged ? 2 : 1;
  for (const sp of spreads) {
    const ang = baseAng + sp;
    sim.bossOrbs.push({
      id: sim.nextId++,
      x: b.x + Math.cos(baseAng) * 32, y: b.y - 48,
      vx: Math.cos(ang) * orbSpeed, vy: Math.sin(ang) * orbSpeed,
      radius: 20, life: 3.0, damage: dmg,
    });
  }
  sim.events.push({ type: 'arena_spike_orb', x: b.x, y: b.y - 48 });
}

// Real-time hazard tick (never scaled by the watch).
function stepArenaSpikes(sim, dt) {
  const field = sim.arenaSpikes;
  if (!field || field.state === 'idle') return;
  field.timer -= dt;
  if (field.state === 'warn') {
    if (field.timer <= 0) {
      field.state = 'active';
      field.timer = ARENA_SPIKE_DURATION;
      sim.shake = Math.max(sim.shake, 0.44);
      sim.events.push({ type: 'arena_spike_erupt' });
      setBanner(sim, '尖刺刺出！3 秒内不能落地——用风铃腾空躲避，当心辅助光球！', 2.4);
    }
    return;
  }
  if (field.state === 'active') {
    const p = sim.player;
    if (!sim.failed && (sim.phase === 1 || sim.phase === 2)) {
      for (const plat of ARENA_PLATFORMS) {
        if (p.x < plat.x - 2 || p.x > plat.x + plat.w + 2) continue;
        if (p.y >= plat.y - ARENA_SPIKE_HEIGHT + 12 && p.y <= plat.y + 18) {
          hurtPlayer(sim, p.x < plat.x + plat.w * 0.5 ? -1 : 1, sim.boss.enraged ? 2 : 1);
          break;
        }
      }
    }
    if (field.timer <= 0) {
      field.state = 'idle'; field.timer = 0;
      sim.events.push({ type: 'arena_spike_end' });
      addCallout(sim, clamp(sim.player.x, 120, ARENA_W - 120), 232, '尖刺退去！', '#9cf8ff');
    }
  }
}

// ==================== Player physics: ported from season-course.ts stepSeasonSimulation ====================
// Input buffers, jump/dash gates, horizontal acceleration, bounce gravity, landing reset and bell
// hits all follow the repo's season-course.ts ("疾行" profile = PROF above) 1:1. The melee
// cadence is the level2(1).html one: slashCD .185s (never an extra readout), strike .188s,
// bufferedAttack .158s. Boss-arena rules only add HP / hurt / boss-hit handling.
function stepPlayer(sim, input, dt) {
  const p = sim.player;
  const axis = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const dx = axis;
  const u = PROF;

  p.dashCd = Math.max(0, p.dashCd - dt);
  p.slashCd = Math.max(0, p.slashCd - dt);
  p.slashTimer = Math.max(0, p.slashTimer - dt);
  p.bounce = Math.max(0, p.bounce - dt);
  p.invuln = Math.max(0, p.invuln - dt);
  p.refresh = Math.max(0, p.refresh - dt);
  p.land = Math.max(0, p.land - dt);

  // Repo: on ground → grace = 0.112, airDash = 1; otherwise grace counts down.
  if (p.onGround) { p.grace = 0.112; p.airDash = 1; }
  else p.grace = Math.max(0, p.grace - dt);

  if (dx && p.dashTicks === 0) p.face = dx;

  // STRICTLY SINGLE-JUMP ONLY (repo gate order): bufferedJump>0 && grace>0 &&
  // (!dash || dash<ticks-4) && bounce<=1.095. Carry from an interrupted dash is clamped ±650.
  if (sim.bufferedJump > 0 && p.grace > 0 && (!p.dashTicks || p.dashTicks < u.ticks - 4) && p.bounce <= 1.095) {
    const carry = p.dashTicks ? p.dashDir * Math.max(620, Math.abs(p.vx)) : p.vx;
    p.vx = clamp(carry, -650, 650);
    p.dashTicks = 0;
    p.onGround = false;
    p.grace = 0;
    p.land = 0;
    p.vy = -u.up;
    sim.bufferedJump = 0;
    sim.events.push({ type: 'jump' });
  }

  // 1 Rechargeable Air-Dash (repo: bufferedDash 0.125, dashCD, airDash>0, bounce<1.13).
  if (sim.bufferedDash > 0 && p.dashCd <= 0 && p.airDash > 0 && p.bounce < 1.13) {
    sim.bufferedDash = 0;
    p.dashTicks = u.ticks;
    p.dashDir = p.face;
    p.dashCd = u.cd;
    if (!p.onGround) p.airDash = 0;
    p.slashTimer = 0;
    p.land = 0;
    p.bounce = 0;
    sim.events.push({ type: 'dash' });
  }

  // Melee attack start: exactly the level2(1).html / season-course rule:
  // bufferedAttack 0.158s, slashCD .185s, swing parity, aim assist. No extra readout.
  if (sim.bufferedAttack > 0 && p.slashCd <= 0) {
    const aimBell = findTargetBell(sim, dx, input.down, true);
    p.slashDown = input.down && !p.onGround;
    p.swing = p.swing ? 0 : 1;
    p.slashTimer = SWING_DURATION;
    p.slashCd = 0.185;
    p.slashHitBell = false;
    p.aim = aimBell
      ? Math.atan2(aimBell.y - (p.y - 46), aimBell.x - p.x)
      : p.slashDown ? Math.PI / 2 : p.face < 0 ? Math.PI : 0;
    sim.bufferedAttack = 0;
    sim.events.push({ type: 'slash' });
  }

  // Repo: buffers tick down after the trigger checks.
  sim.bufferedJump = Math.max(0, sim.bufferedJump - dt);
  sim.bufferedDash = Math.max(0, sim.bufferedDash - dt);
  sim.bufferedAttack = Math.max(0, sim.bufferedAttack - dt);

  // Horizontal movement (repo: dash branch / bounce-speed blend / fast-decel 1850).
  // Ice-slide & tailwind branches are omitted: the boss arena has neither surface type.
  if (p.dashTicks > 0) {
    p.vx = u.dash * p.dashDir;
    p.vy = 0;
    p.dashTicks--;
    p.x += p.vx * dt;
    if (!p.dashTicks) p.vx = p.dashDir * 605;
  } else {
    const baseSpeed = p.bounce ? mix(u.speed, p.boost, clamp(p.bounce / 0.18, 0, 1)) : u.speed;
    const fast = dx !== 0 && dx * p.vx > baseSpeed;
    let acc;
    if (fast) acc = 1850;
    else if (!dx) acc = p.onGround ? u.brake : u.airStop;
    else if (dx * p.vx < 0) acc = p.onGround ? u.reverse : u.air * 1.72;
    else acc = p.onGround ? u.accel : u.air;
    const targetVx = dx * baseSpeed;
    p.vx = approach(p.vx, targetVx, acc * dt);
    p.x += p.vx * dt;
  }

  const clampedX = clamp(p.x, 70, ARENA_W - 70);
  if (clampedX !== p.x) { p.x = clampedX; p.vx = 0; }

  // Repo groundedAt(x) = x > slab.x - 10 && x < slab.x + w + 10. Keeps the boss arena's
  // one-way floating ledges (hold ↓ to drop through) on top of the repo support check.
  if (p.onGround) {
    let supported = false;
    for (const plat of ARENA_PLATFORMS) {
      if (plat.kind === 'ledge' && input.down) continue;
      if (Math.abs(plat.y - p.y) <= 1.5 && p.x > plat.x - 10 && p.x < plat.x + plat.w + 10) { supported = true; break; }
    }
    if (!supported) {
      p.onGround = false;
      if (p.dashTicks > 0) p.airDash = 0;
    }
  }

  // Vertical integration & landing (repo bounce gravity: 3300 rising / 3900 falling /
  // 2240 in the |vy|<124 apex zone; normal fall factor 1.46; jump cut only when not bouncing).
  if (!p.onGround && p.dashTicks === 0) {
    if (!input.jumpHeld && !p.bounce && p.vy < -u.cut) {
      p.vy = Math.min(-u.cut, p.vy + 10000 * dt);
    }
    const g = p.bounce
      ? Math.abs(p.vy) < 124 ? 2240 : p.vy <= 0 ? 3300 : 3900
      : u.gravity * (Math.abs(p.vy) < 124 && input.jumpHeld ? 0.66 : p.vy > 0 ? u.fall : 1);
    const oldY = p.y;
    p.vy = Math.min(1320, p.vy + g * dt);
    p.y += p.vy * dt;

    if (p.vy >= 0) {
      let landing = null;
      for (const plat of ARENA_PLATFORMS) {
        if (plat.kind === 'ledge' && input.down) continue;
        if (!(p.x > plat.x - 10 && p.x < plat.x + plat.w + 10)) continue;
        if (oldY > plat.y + 6 || p.y < plat.y) continue;
        if (!landing || plat.y < landing.y) landing = plat;
      }
      if (landing) {
        const impact = p.vy;
        p.y = landing.y;
        p.vy = 0;
        p.onGround = true;
        p.airDash = 1;
        p.bounce = 0;
        p.aerialChain = 0;
        p.usedBell = -1;
        p.land = impact > 650 ? 0.09 : 0.045;
        if (impact > 240) sim.events.push({ type: 'land', x: p.x, y: p.y, speed: impact });
      }
    }
  }

  if (p.onGround && Math.abs(p.vx) > 25 && p.dashTicks === 0) {
    p.runClock += (Math.abs(p.vx) * dt) / 35;
  } else {
    p.runClock = 0;
  }

  // Melee resolution (repo: active while strike > 0.008, once per swing via p.hit).
  if (!p.slashHitBell && p.slashTimer > 0.008) {
    const activeBell = findTargetBell(sim, dx, input.down, false);
    if (activeBell) hitBell(sim, activeBell, dx, input.down);
  }
  // Boss hit — level2(1).html stepCombat() spirit-hit rules, field for field:
  //   a = strike > .02 || pressAttack; slashHandledSwing rearms when !a || strike > prevSwing + .01;
  //   hit circle = (p.x + face*46, p.y - 44), radius = enemy.radius + 78;
  //   only ONE enemy hit per swing; a bell hit (strike reset to .188) rearms the swing.
  const swingActive = p.slashTimer > 0.02 || input.slashPressed;
  if (!swingActive || p.slashTimer > p.prevSwing + 0.01) p.slashHandledSwing = false;
  p.prevSwing = p.slashTimer;
  if (swingActive && !p.slashHandledSwing && (sim.phase === 1 || sim.phase === 2)) {
    const boss = sim.boss;
    const hx = p.x + p.face * 46;
    const hy = p.y - 44;
    if (Math.hypot(hx - boss.x, hy - (boss.y - 46)) <= BOSS_HIT_RADIUS + 78) {
      p.slashHandledSwing = true;
      damageBoss(sim, PLAYER_MELEE_DAMAGE, 'melee');
    }
  }

}

// Repo bell-hit resolution (season-course.ts: "Melee resolution: active bell first").
// Scale the clamped rise so high and low hits both get a shorter arc.
const BELL_RISE_SCALE = 0.89;
function hitBell(sim, bell, axis, down) {
  const p = sim.player;
  const side = bell.forceDir ?? (axis || Math.sign(p.vx) || p.face);
  const launchDir = bell.forceDir ?? axis;
  const plunge = down && !p.onGround;
  const precise = Math.hypot(bell.x - p.x, bell.y - p.y + 46) < 98;
  const maxRise = bell.kind === 'thermal' ? 465 : bell.kind === 'vine' ? 440 : 390;
  const rise = clamp(p.y - bell.y + bell.height + (plunge ? 24 : 0), 165, maxRise) * BELL_RISE_SCALE;
  p.aim = Math.atan2(bell.y - p.y + 46, bell.x - p.x);

  p.slashHitBell = true;
  p.slashTimer = SWING_DURATION;
  p.slashCd = 0.1;
  p.usedBell = bell.id;
  bell.ring = 1;
  bell.lit = true;
  bell.lock = 0.34;
  bell.hitDir = side;
  bell.kick = 1;

  p.face = side;
  p.dashTicks = 0;
  p.land = 0;
  p.vy = -Math.sqrt(2 * 3300 * rise);
  const impulse = launchDir ? computeBellImpulse(bell, rise, p.x, p.y, launchDir) : bell.speed;
  p.vx = launchDir ? launchDir * impulse : plunge ? 0 : side * Math.min(200, Math.abs(p.vx) * 0.45);
  p.onGround = false;
  p.grace = 0;
  p.bounce = 1.18;
  p.boost = impulse;
  p.airDash = 1;
  p.dashCd = 0;
  p.refresh = 0.38;
  sim.bufferedJump = 0;
  sim.bufferedDash = 0;
  sim.bufferedAttack = 0;
  p.aerialChain++;
  sim.shake = Math.max(sim.shake, precise ? 0.21 : 0.13);
  sim.hitstop = precise ? 0.036 : 0.022;
  sim.events.push({
    type: 'chime', bellId: bell.id, chain: p.aerialChain, precise, kind: bell.kind,
    x: bell.x, y: bell.y, rise, impulse,
  });
  addCallout(sim, bell.x, bell.y - 44, p.aerialChain > 1 ? `风铃踏空 ×${p.aerialChain}` : '风铃回弹!', '#ffe394');
}

function stepBells(sim, dt) {
  // Repo bell timers (season-course.ts): lock 1/s, ring 1.65/s, kick 5.5/s.
  // The renderer derives the swinging angle from ring & hitDir exactly like renderer2d.ts.
  for (const bell of sim.bells) {
    bell.lock = Math.max(0, bell.lock - dt);
    bell.ring = Math.max(0, bell.ring - dt * 1.65);
    bell.kick = Math.max(0, bell.kick - dt * 5.5);
  }
}

function spawnGroundSpikesUnderPlayer(sim) {
  const p = sim.player;
  const b = sim.boss;
  const dmg = b.enraged ? 2 : 1;

  let surfaceY = FLOOR_Y;
  let minX = 80, maxX = ARENA_W - 80;
  for (const plat of ARENA_PLATFORMS) {
    if (plat.kind === 'ledge' && p.x >= plat.x - 24 && p.x <= plat.x + plat.w + 24 && p.y <= plat.y + 24) {
      surfaceY = plat.y;
      minX = plat.x + 28;
      maxX = plat.x + plat.w - 28;
      break;
    }
  }

  // Every ground-spike cast is now a triple spike (left / centre / right), in both phases.
  const offsets = [-92, 0, 92];
  const warnTime = b.enraged ? 0.56 : 0.72;
  for (const dx of offsets) {
    const sx = clamp(p.x + dx, minX, maxX);
    sim.groundSpikes.push({
      id: sim.nextId++, x: sx, y: surfaceY, w: 44, h: 108,
      state: 'warn', timer: warnTime, progress: 0, damage: dmg, hitPlayer: false,
    });
  }
  addCallout(sim, p.x, surfaceY - 120, '！', '#ff9db5');
}

function fireRadialBarrage(sim, kind) {
  const b = sim.boss;
  // Denser 360° ice-cone / fireball barrage: 36 projectiles (every 10° instead of every 15°).
  const count = 36;
  const cx = b.x, cy = b.y - 48;
  const phaseOffset = (sim.nextId % 4) * 0.065;
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * TAU + phaseOffset;
    sim.radialProjectiles.push({
      id: sim.nextId++,
      kind,
      x: cx + Math.cos(ang) * 28,
      y: cy + Math.sin(ang) * 28,
      vx: Math.cos(ang) * RADIAL_BARRAGE_SPEED,
      vy: Math.sin(ang) * RADIAL_BARRAGE_SPEED,
      angle: ang,
      radius: kind === 'fireball' ? 17 : 15,
      life: 5.5,
      damage: 2,
    });
  }
  b.lastRadialKind = kind;
  sim.shake = Math.max(sim.shake, 0.36);
  sim.events.push({ type: 'radial_cast', kind, x: cx, y: cy });
  addCallout(sim, cx, cy - 86, kind === 'icicle' ? '冰锥' : '火球', kind === 'icicle' ? '#acfbff' : '#ffb36d');
}

function applyBossGravityAndPlatforms(sim, dt) {
  const b = sim.boss;
  const prevY = b.y;
  b.x = clamp(b.x + b.vx * dt, 90, ARENA_W - 90);
  b.vy = Math.min(1320, b.vy + 2750 * dt);
  b.y += b.vy * dt;

  b.onGround = false;
  if (b.vy >= 0) {
    for (const plat of ARENA_PLATFORMS) {
      if (!isPlatformSolid(sim, plat)) continue;
      if (b.x + BOSS_HALF_W < plat.x || b.x - BOSS_HALF_W > plat.x + plat.w) continue;
      if (plat.kind === 'ledge' && sim.player.y > plat.y + 45 && b.ai !== 'jump_chase') continue;
      if (prevY <= plat.y + 16 && b.y >= plat.y) {
        b.y = plat.y; b.vy = 0; b.onGround = true;
        break;
      }
    }
  }

}

function stepBoss(sim, dt) {
  const b = sim.boss, p = sim.player;
  // Watch slow: boss AI / movement / attack timers / gravity run at 60% time (0.6x) in phases 1–2.
  // The arena-spike cast states are excluded: spike warning + 3s spike duration never slow.
  if ((sim.phase === 1 || sim.phase === 2) && sim.watchActive > 0 &&
      b.ai !== 'arena_spike_cast' && b.ai !== 'arena_spike_recover') {
    dt = dt * WATCH_TIME_SCALE;
  }
  b.stateTimer += dt;
  b.attackCooldown = Math.max(0, b.attackCooldown - dt);
  b.radialCooldown = Math.max(0, b.radialCooldown - dt);
  b.jumpCooldown = Math.max(0, b.jumpCooldown - dt);
  b.arenaSpikeCooldown = Math.max(0, (b.arenaSpikeCooldown || 0) - dt);

  for (const ghost of b.afterimages) ghost.alpha -= dt * 3.0;
  b.afterimages = b.afterimages.filter((g) => g.alpha > 0.02);

  if (sim.phase === 1 || sim.phase === 2) {
    const speedMul = b.enraged ? 1.34 : 1.0;
    const dmg = b.enraged ? 2 : 1;

    if (b.ai === 'enrage_roar') {
      b.vx = 0;
      applyBossGravityAndPlatforms(sim, dt);
      if (b.stateTimer >= 0.7) { b.ai = 'chase'; b.stateTimer = 0; }
      return;
    }

    if (b.ai === 'chase') {
      const dx = p.x - b.x;
      b.face = dx >= 0 ? 1 : -1;

      // Round 6: personal space. Outside mirror_lunge the boss never walks/jumps into the
      // player's face. It approaches only down to ~250px, retreats when the gap drops below
      // ~210px (e.g. right after a lunge), and holds in the 210–250px band.
      const gap = Math.abs(dx);
      let desiredVx = 0;
      if (gap > BOSS_STANDOFF + BOSS_STANDOFF_BAND) desiredVx = Math.sign(dx) * 290 * speedMul;
      else if (gap < BOSS_STANDOFF - BOSS_STANDOFF_BAND) desiredVx = (dx >= 0 ? -1 : 1) * 290 * speedMul;

      b.vx = desiredVx;
      applyBossGravityAndPlatforms(sim, dt);

      // Round 6: jump_chase (jumping at the player) is disabled — the only skill allowed to
      // close in (突脸) is mirror_lunge. The boss fights from range with spikes, orbs & radial.

      // Specials keep their priority, but must also wait for the previous attack's cooldown.
      const canAttack = b.attackCooldown <= 0;

      // Phase 2 NEW SKILL: spikes on every standable platform (floor + both floating ledges).
      // The player has to stay airborne through wind-bell bounces until the field retracts.
      if (canAttack && b.enraged && b.onGround && b.arenaSpikeCooldown <= 0) {
        b.arenaSpikeCooldown = ARENA_SPIKE_INTERVAL;
        b.attackSeq = (b.attackSeq || 0) + 1;
        b.ai = 'arena_spike_cast'; b.stateTimer = 0; b.vx = 0;
        b.arenaOrbsFired = 0;
        startArenaSpikes(sim);
        return;
      }

      // Phase 2 Enraged 360° Radial Barrage (forbidden if player is cornered near left/right walls!)
      if (canAttack && b.enraged && b.radialCooldown <= 0 && !isPlayerInWallCorner(sim)) {
        b.radialCooldown = 4.5;
        b.attackSeq = (b.attackSeq || 0) + 1;
        b.pendingRadialKind = pickRadialElementForSeason(sim);
        b.ai = 'radial_charge'; b.stateTimer = 0; b.vx = 0;
        return;
      }

      if (canAttack) {
        b.attackCooldown = b.enraged ? 1.55 : 2.25;
        b.attackSeq = (b.attackSeq || 0) + 1;
        const rollValue = sim.nextId + Math.floor(sim.time * 10);
        let roll = rollValue % 3;
        // Round 8: in phase 1, if the player keeps bouncing on wind bells without landing
        // (aerialChain > 0 and still airborne), the boss may attack with orbs even at close
        // range — orbs become its chosen attack method against a bell-hopping player.
        const bellAirborne = !p.onGround && p.aerialChain > 0;
        if (sim.phase === 1 && bellAirborne) roll = 2;
        // Round 6: otherwise no long-range orb cast while the horizontal gap is < 1/3 map.
        else if (roll === 2 && Math.abs(p.x - b.x) < ORB_CAST_MIN_RANGE) roll = 1; // → spike_cast
        if (roll === 0) {
          b.ai = 'mirror_lock'; b.stateTimer = 0;
          b.lockTargetX = clamp(p.x, 120, ARENA_W - 120);
          b.lockTargetY = clamp(p.y, 260, FLOOR_Y);
          b.face = b.lockTargetX >= b.x ? 1 : -1;
          b.vx = 0;
          sim.events.push({ type: 'boss_lock', x: b.lockTargetX, y: b.lockTargetY });
        } else if (roll === 1) {
          b.ai = 'spike_cast'; b.stateTimer = 0; b.vx = 0;
          spawnGroundSpikesUnderPlayer(sim);
        } else {
          b.ai = 'ranged_cast'; b.stateTimer = 0; b.vx = 0;
          const baseAng = Math.atan2(p.y - 42 - (b.y - 48), p.x - b.x);
          const spreads = b.enraged ? [-ENRAGED_ORB_SPREAD, 0, ENRAGED_ORB_SPREAD] : [0];
          const orbSpeed = b.enraged ? 590 : 470;
          for (const sp of spreads) {
            const ang = baseAng + sp;
            sim.bossOrbs.push({
              id: sim.nextId++,
              x: b.x + b.face * 32, y: b.y - 48,
              vx: Math.cos(ang) * orbSpeed, vy: Math.sin(ang) * orbSpeed,
              radius: 20, life: 3.0, damage: dmg,
            });
          }
        }
      }
      return;
    }

    if (b.ai === 'arena_spike_cast') {
      // Real-time cast (dt is not slowed for this state): warn 2.0s → spikes 3.0s → 0.5s recovery.
      // The boss stays planted in a channeling pose while the whole arena is covered in spikes.
      b.vx = 0;
      applyBossGravityAndPlatforms(sim, dt);
      // Round 8: auxiliary orb volleys while the arena-spike skill is running.
      while ((b.arenaOrbsFired || 0) < ARENA_SPIKE_ORB_VOLLEYS &&
             b.stateTimer >= ARENA_SPIKE_ORB_FIRST + (b.arenaOrbsFired || 0) * ARENA_SPIKE_ORB_INTERVAL) {
        b.arenaOrbsFired = (b.arenaOrbsFired || 0) + 1;
        fireArenaSpikeOrbs(sim);
      }
      if (b.stateTimer >= ARENA_SPIKE_WARN + ARENA_SPIKE_DURATION + ARENA_SPIKE_RECOVER) {
        b.ai = 'chase'; b.stateTimer = 0; b.attackCooldown = 0.9;
        b.radialCooldown = Math.max(b.radialCooldown, 0.9);
      }
      return;
    }

    if (b.ai === 'jump_chase') {
      applyBossGravityAndPlatforms(sim, dt);
      if (Math.floor(sim.time * 28) !== Math.floor((sim.time - dt) * 28)) {
        b.afterimages.push({ x: b.x, y: b.y, face: b.face, frame: 2, alpha: 0.45 });
      }
      if (b.onGround || b.stateTimer >= 1.1) { b.ai = 'chase'; b.stateTimer = 0; }
      return;
    }

    if (b.ai === 'mirror_lock') {
      b.vx = 0;
      const lockDur = b.enraged ? 0.46 : 0.62;
      if (b.stateTimer >= lockDur) {
        b.ai = 'mirror_lunge'; b.stateTimer = 0;
        const dx = b.lockTargetX - b.x, dy = b.lockTargetY - b.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const speed = b.enraged ? 960 : 780;
        b.vx = (dx / dist) * speed; b.vy = (dy / dist) * speed;
        b.onGround = false; b.face = b.vx >= 0 ? 1 : -1;
      }
      return;
    }

    if (b.ai === 'mirror_lunge') {
      b.x = clamp(b.x + b.vx * dt, 90, ARENA_W - 90);
      b.y = clamp(b.y + b.vy * dt, 210, FLOOR_Y + 42);
      if (Math.floor(sim.time * 42) !== Math.floor((sim.time - dt) * 42)) {
        b.afterimages.push({ x: b.x, y: b.y, face: b.face, frame: 9, alpha: 0.65 });
      }

      if (Math.abs(p.x - b.x) < 44 && Math.abs(p.y - b.y) < 62) {
        hurtPlayer(sim, p.x < b.x ? -1 : 1, dmg);
      }

      if (b.stateTimer >= (b.enraged ? 0.48 : 0.56) || Math.hypot(b.x - b.lockTargetX, b.y - b.lockTargetY) < 32) {
        b.ai = 'chase'; b.stateTimer = 0; b.vy = Math.max(0, b.vy * 0.2);
      }
      return;
    }

    if (b.ai === 'spike_cast' || b.ai === 'ranged_cast') {
      b.vx = 0;
      applyBossGravityAndPlatforms(sim, dt);
      if (b.stateTimer >= (b.enraged ? 0.38 : 0.5)) { b.ai = 'chase'; b.stateTimer = 0; }
      return;
    }

    if (b.ai === 'radial_charge') {
      b.vx = 0;
      applyBossGravityAndPlatforms(sim, dt);
      if (b.stateTimer >= 0.45) {
        fireRadialBarrage(sim, b.pendingRadialKind);
        b.ai = 'radial_recover'; b.stateTimer = 0;
      }
      return;
    }

    if (b.ai === 'radial_recover') {
      b.vx = 0;
      applyBossGravityAndPlatforms(sim, dt);
      if (b.stateTimer >= 0.5) { b.ai = 'chase'; b.stateTimer = 0; b.attackCooldown = 0.55; }
      return;
    }
  }
}

function stepProjectilesAndSpikes(sim, dt) {
  const p = sim.player, b = sim.boss;
  // Watch slow applies to boss-owned projectiles (orbs, icicles, fireballs) only.
  // Ground spikes below deliberately keep using real dt.
  const pdt = dt * (sim.watchActive > 0 ? WATCH_TIME_SCALE : 1);

  for (const orb of sim.bossOrbs) {
    orb.x += orb.vx * pdt; orb.y += orb.vy * pdt; orb.life -= pdt;
    if (Math.abs(p.x - orb.x) < orb.radius + 16 && Math.abs(p.y - 40 - orb.y) < orb.radius + 28) {
      hurtPlayer(sim, orb.vx >= 0 ? 1 : -1, orb.damage);
      orb.life = 0;
    }
  }
  sim.bossOrbs = sim.bossOrbs.filter((o) => o.life > 0 && o.x > -40 && o.x < ARENA_W + 40 && o.y > -40 && o.y < ARENA_H + 40);

  for (const sp of sim.groundSpikes) {
    sp.timer -= dt;
    if (sp.state === 'warn') {
      sp.progress = 0;
      if (sp.timer <= 0) {
        sp.state = 'erupt'; sp.timer = 0.42; sp.progress = 1;
        sim.shake = Math.max(sim.shake, 0.22);
        sim.events.push({ type: 'spike_erupt', x: sp.x, y: sp.y });
      }
    } else if (sp.state === 'erupt') {
      sp.progress = 1;
      if (!sp.hitPlayer && Math.abs(p.x - sp.x) < sp.w * 0.55 + 14 && p.y >= sp.y - sp.h + 12 && p.y <= sp.y + 18) {
        sp.hitPlayer = true;
        hurtPlayer(sim, p.x < sp.x ? -1 : 1, sp.damage);
      }
      if (sp.timer <= 0) { sp.state = 'retract'; sp.timer = 0.22; }
    } else if (sp.state === 'retract') {
      sp.progress = clamp(sp.timer / 0.22, 0, 1);
      if (sp.timer <= 0) sp.state = 'done';
    }
  }
  sim.groundSpikes = sim.groundSpikes.filter((sp) => sp.state !== 'done');

  for (const r of sim.radialProjectiles) {
    r.x += r.vx * pdt; r.y += r.vy * pdt; r.life -= pdt;
    if (Math.hypot(p.x - r.x, p.y - 42 - r.y) < r.radius + 18) {
      hurtPlayer(sim, r.vx >= 0 ? 1 : -1, r.damage);
      r.life = 0;
    }
  }
  sim.radialProjectiles = sim.radialProjectiles.filter((r) => r.life > 0 && r.x > -60 && r.x < ARENA_W + 60 && r.y > -60 && r.y < ARENA_H + 60);
}
