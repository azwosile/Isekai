// The camera challenge runs in a child frame. Keep one player, clock and
// transcript in the arena so transitions never start a second voice.
function bossNarration(sim, player, label, onSealed, music, onHeard) {
  const heard = new Map(), cleared = new Set();
  let queue = [], active = '', clock = 0, next = 0, fallback = 0, paused = false;
  let deaths = 0, palmFails = 0, earlyHits = 0, early = false;
  let contacts = 0, used = false, spikes = false, hurt = false, clean = true, chimes = 0;
  let duel = '', focus = '', since = 0, caught = 0, final = false;
  let lastPosition = 0, stalled = 0;
  const fight = () => !sim.failed && (sim.phase === 1 || sim.phase === 2) && !duel;
  const untouched = () => fight() && sim.phase === 1 && sim.boss.hp === sim.boss.maxHp;
  const ready = () => duel === 'focus' && focus === 'ready' && final;
  const finished = (id, delay = 0) => heard.has(id) && clock - heard.get(id) >= delay;
  player.volume = .4;
  function stop() {
    player.pause();
    if (active) music?.setSpeaking(false);
    active = label.textContent = '';
    delete label.dataset.line;
    fallback = lastPosition = stalled = 0;
  }
  function flush() {
    stop();
    queue = [];
  }
  function play(id) {
    stop();
    active = label.dataset.line = id;
    onHeard?.(id);
    label.textContent = window.bossLines[id];
    // A blocked clip still has a timed caption. Keep the music low until
    // that caption clears, including when playback later becomes available.
    music?.setSpeaking(true);
    player.src = window.bossClips?.[id] || './voice/' + id + '.mp3';
    resume(id);
  }
  const readingTime = () => Math.max(2, label.textContent.length / 5);
  function resume(id) {
    player.play().catch(() => {
      if (active === id && !paused && !fallback) fallback = readingTime();
    });
  }
  function request(id, valid = fight, priority = false) {
    if (!id || active === id || heard.has(id) || queue.some(q => q.id === id)) return;
    queue[priority ? 'unshift' : 'push']({ id, valid });
  }
  // A warning delivered after the spikes erupt would instruct the player
  // to jump too late. Hard cuts are limited to time-critical scene changes.
  function immediate(id) {
    if (active === id || heard.has(id)) return;
    flush();
    play(id);
  }
  function retry() {
    flush();
    contacts = 0;
    used = early = spikes = false;
    duel = focus = '';
    caught = 0;
  }
  function reset() {
    retry();
    heard.clear();
    cleared.clear();
    deaths = palmFails = earlyHits = next = 0;
  }
  function failed() {
    flush();
    if (sim.phase !== 3) {
      const lines = {1:'c08', 3:'c08a', 5:'c08b', 10:'c08c'};
      request(lines[++deaths], () => sim.failed);
    } else {
      palmFails++;
      earlyHits = early ? earlyHits + 1 : 0;
      if (palmFails === 1) request('c10', () => sim.failed);
      if (sim.palmDodges === 2) request('c10b', () => sim.failed);
      else if (earlyHits >= 2) request('c10a', () => sim.failed);
    }
  }
  function event(e) {
    switch (e.type) {
      case 'boss_hit': if (sim.boss.hp === sim.boss.maxHp - 1) request('c03', () => fight() && sim.phase === 1); break;
      case 'watch_start': used = true; request('c04a', fight, true); break;
      case 'boss_enrage': request('c05', fight, true); break;
      case 'player_hit':
        if (e.source === 'contact' && ++contacts >= 2) request('c02b');
        if (spikes) clean = false;
        if (e.source === 'arena') hurt = true;
        if (e.source === 'icicle' || e.source === 'fireball')
          request(e.source === 'icicle' ? 'c06' : 'c06a', () => fight() && !cleared.has(e.source));
        break;
      case 'radial_cleared':
        cleared.add(e.kind);
        if (cleared.size === 2) request('c06b');
        break;
      case 'arena_spike_warn':
        spikes = clean = true; hurt = false; chimes = 0;
        immediate('c07');
        break;
      case 'chime': if (spikes) chimes++; break;
      case 'arena_spike_end':
        spikes = false;
        if (hurt || (clean && chimes >= 2)) request(hurt ? 'c07a' : 'c07b',
          () => fight() && !spikes && !finished('c07a') && !finished('c07b'), true);
        break;
      case 'boss_dead': if (finished('c09')) flush(); else immediate('c09'); break;
      case 'paper_light': flush(); break;
      case 'dash': if (sim.palmStage === 'aim') early = true; break;
      case 'palm_slam_impact': if (e.dodged) early = false; break;
      case 'print_failed': failed(); break;
      case 'launch_print_demo': duel = 'printing'; request('c11', () => !!duel); break;
    }
  }
  function camera(state, step, last) {
    if (duel === state && focus === step && final === last) return;
    const previous = duel;
    const changed = duel !== state;
    duel = state; focus = step; final = last; since = clock;
    if (!changed) return;
    if (state === 'intro') {
      // v7 ends an attempt at the first caught shutter. Preserve the
      // consecutive miss count across reprints, but never across a dodge.
      if (previous !== 'caught') caught = 0;
      if (previous !== 'caught' && previous !== 'lost') {
        if (active !== 'c11') flush();
        request('c12', () => ['intro', 'track', 'lock'].includes(duel));
      }
    }
    if (state === 'caught') {
      flush();
      if (++caught >= 2) request('c12a', () => caught >= 2, true);
    }
    if (state === 'raise' || state === 'reload') caught = 0;
    if (state === 'raise' && !last)
      request('c13', () => duel === 'raise' || (duel === 'focus' && focus === 'seek'));
    if (state === 'lost') {
      flush();
      caught = 0;
      request('c14', () => ['lost', 'intro', 'track', 'lock'].includes(duel), true);
    }
    if (state === 'proof') request('c15', () => ['proof', 'track', 'lock', 'caught'].includes(duel));
    if (state === 'develop') flush();
    if (state === 'end') request('c17', () => duel === 'end');
  }
  function tick(dt, hold) {
    if (paused !== hold) {
      paused = hold;
      if (hold) player.pause();
      else if (active && !fallback && !player.ended) resume(active);
    }
    if (paused) return;
    clock += dt;
    if (active) {
      // A browser may leave play() pending indefinitely. Keep the last
      // subtitle readable even when the media never starts or stops loading.
      if (active === 'c17' && !player.ended) {
        const position = player.currentTime || 0;
        if (position > lastPosition) stalled = fallback = 0;
        else stalled += dt;
        lastPosition = position;
        if (!fallback && (player.error || stalled >= 3)) fallback = readingTime();
      }
      if (fallback) fallback = Math.max(0, fallback - dt);
      else if (!player.ended && !player.error) return;
      if (fallback) return;
      const sealed = active === 'c17' && duel === 'end';
      heard.set(active, clock);
      stop();
      next = clock + 2;
      if (sealed) onSealed?.();
    }
    if (clock < next) return;
    if (fight()) {
      if (sim.elapsedPlayTime >= 2 && sim.phase === 1) request('c01', fight);
      if (finished('c01') && untouched()) request('c02', untouched);
      if (finished('c02', 8) && untouched()) request('c02a', untouched);
      if (!used && sim.player.hp <= 2 && !sim.watchCooldown)
        request('c04', () => fight() && !used && !sim.watchCooldown, true);
    }
    if (duel === 'focus' && focus === 'seek' && clock - since >= 8)
      request('c13a', () => duel === 'focus' && focus === 'seek');
    if (ready()) {
      request('c16', ready, true);
      if (finished('c16', 15)) request('c16a', ready);
      if (finished('c16a', 20)) request('c16b', ready);
    }
    while (queue.length) {
      const q = queue.shift();
      if (q.valid()) { play(q.id); break; }
    }
  }
  function unlock() {
    if (paused || !active || !fallback || player.error || stalled >= 3) return;
    fallback = 0;
    resume(active);
  }
  return { tick, event, reset, retry, camera, unlock };
}
