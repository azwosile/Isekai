// Opt-in. Only count frames submitted by the game, never an independent RAF.
(() => {
  const embedded = parent !== window;
  const frame = () => document.getElementById('printDemoFrame')?.contentWindow;
  let enabled = false, label, last, shown, refresh = 0, sum = 0;
  const samples = [];
  function reset() {
    last = shown = undefined;
    samples.length = sum = refresh = 0;
    if (label) label.hidden = true;
  }
  function setEnabled(on) {
    enabled = on;
    reset();
  }
  function toggle() {
    setEnabled(!enabled);
    if (embedded) parent.postMessage({type:'arena-meter', on:enabled}, '*');
    else frame()?.postMessage({type:'arena-meter', on:enabled}, '*');
  }
  window.addEventListener('keydown', e => {
    if (e.code !== 'KeyP' || e.altKey || e.metaKey || e.ctrlKey || e.isComposing) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    if (!e.repeat) toggle();
  }, true);
  window.addEventListener('message', e => {
    if (!e.source || e.source !== (embedded ? parent : frame())) return;
    if (!embedded && e.data?.type === 'arena-meter-ready') {
      e.source.postMessage({type:'arena-meter',on:enabled}, '*');
    }
    if (e.data?.type === 'arena-meter' && typeof e.data.on === 'boolean') setEnabled(e.data.on);
  });
  if (embedded) parent.postMessage({type:'arena-meter-ready'}, '*');
  document.addEventListener('visibilitychange', reset);
  function sample(now, canvas) {
    if (!enabled || document.hidden) return;
    if (!label) {
      label = document.createElement('div');
      label.id = 'frameStats';
      label.style.cssText = 'position:fixed;bottom:9px;left:10px;z-index:120;pointer-events:none;' +
        'font:600 clamp(10px,1.2vw,13px)/1.6 ui-monospace,monospace;font-variant-numeric:tabular-nums;' +
        'padding:3px 9px;border-radius:5px;color:#befded;background:rgba(5,19,34,.85);white-space:nowrap';
      document.body.appendChild(label);
    }
    if (shown !== canvas) {
      shown = canvas;
      refresh = 0;
      label.style.bottom = canvas.id === 'arena' && document.getElementById('combat')?.hidden === false
        ? 'calc(clamp(12px,2vw,38px) + 52px)' : '8px';
    }
    if (last === undefined) {
      label.hidden = false;
      label.textContent = 'FPS  ·  采样中';
      last = now;
      refresh = now + 600;
      return;
    }
    const dt = now - last;
    last = now;
    if (dt <= 0) return;
    samples.push(dt);
    sum += dt;
    while (sum - samples[0] >= 5000) sum -= samples.shift();
    if (now < refresh) return;
    refresh = now + 750;
    const count = Math.ceil(samples.length / 100);
    const worst = samples.slice().sort((a,b) => b-a).slice(0,count);
    const low = 1000 * count / worst.reduce((a,b) => a+b, 0);
    const fps = 1000 * samples.length / sum;
    const api = canvas.id === 'arena' ? '2D' : 'WebGL2';
    label.textContent = fps.toFixed(1) + ' FPS   ·   1% Low ' + low.toFixed(1) +
      '   ·   ' + api + '  ' + canvas.width + '×' + canvas.height;
  }
  window.arenaMeter = {sample,reset};
})();
