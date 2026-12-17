export function mount(canvas) {
  const ctx = canvas.getContext('2d')
  return () => {
    ctx.fillStyle = '#101428'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = '#56f5cb'
    ctx.fillRect(canvas.width / 2 - 42, canvas.height / 2 - 42, 84, 84)
  }
}
