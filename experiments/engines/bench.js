const id = new URLSearchParams(location.search).get('id') || 'three'
function surface() {
  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 360
  canvas.tabIndex = 0
  document.body.append(canvas)
  return canvas
}
const nextFrame = () => new Promise(requestAnimationFrame)
async function run() {
  const a = surface()
  const pair = id === 'single' || id.startsWith('dual-')
  const b = id.startsWith('dual-') ? surface() : a
  const drawA = await (await import('./' + (pair ? 'three' : id) + '.js')).mount(a, id === 'single')
  const drawB =
    b === a ? () => drawA(true) : await (await import('./' + id.slice(5) + '.js')).mount(b)
  drawA()
  if (!pair) {
    await nextFrame()
    drawA()
    return { id }
  }
  const timings = []
  let wrongFocus = 0,
    routed = 0,
    active = a
  document.addEventListener('keydown', (e) => {
    if (e.target === active) routed++
  })
  for (let i = 0; i < 70; i++) {
    await nextFrame()
    active = i % 2 ? a : b
    const start = performance.now()
    a.hidden = active !== a
    b.hidden = active !== b
    active.focus({ preventScroll: true })
    if (active !== document.activeElement) wrongFocus++
    if (i % 2) drawA()
    else drawB()
    if (i >= 10) timings.push(performance.now() - start)
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', bubbles: true }))
  }
  const resized = [...new Set([a, b])]
  for (const surface of resized) surface.style.width = '800px'
  for (const canvas of resized) {
    canvas.width = 800
    canvas.height = 450
  }
  drawB()
  drawA()
  timings.sort((x, y) => x - y)
  return {
    id,
    wrongFocus,
    routed,
    resize: resized.every((c) => c.width === 800 && c.height === 450),
    median: timings[30],
    p95: timings[56],
    surfaces: resized.length,
  }
}
window.result = run()
