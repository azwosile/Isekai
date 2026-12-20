import { drawRift } from './rift.ts'
import { createBreeze } from './breeze.ts'
import { resolveOpeningAsset } from './assets.ts'
import { COURSE_TERMINAL } from '../../world2d/season-course.ts'
import { blueprint, furniture } from '../../levels/windclock/archive-props.ts'
import { smooth as S, glow, star } from '../passage-ep6/passage/paper.ts'
import type { CutsceneBridge } from './cutscene-bridge.ts'

const SCAN = 1.36
const WIND = 5.52
export const RIFT_TIME = 1.5

// Bind the 2D ink, live card, print rig and north-wall reveal to one playhead.
// Only the set dressing is shared with Windclock. Its game state never boots.
export async function createFirstPrint(bridge: CutsceneBridge) {
  const { stage, audio } = bridge
  const { studio, game, mini } = stage
  const { view, canvas } = game
  const { ctx } = view
  const atlas = new Image()
  atlas.src = resolveOpeningAsset('world2d/mini-dark-sylvia.png')
  await atlas.decode()
  const set = furniture(studio.light.paint)
  const page = blueprint()
  studio.scene.add(set, page)
  studio.skip.push(page)
  const breeze = createBreeze(studio, mini.anchor)
  const fault = document.getElementById('fault')!
  const line = document.getElementById('quip')!
  const plate = document.createElement('canvas')
  const capture = plate.getContext('2d')!
  const patch = document.createElement('canvas')
  const ink = patch.getContext('2d', { alpha: false })!
  let left = 0, top = 0
  let last = -1
  function reset() {
    stage.setScanPatch(null)
    breeze.update(-1)
    fault.style.opacity = line.style.opacity = '0'
    last = -1
    page.rotation.set(0,0,-0.05)
  }
  reset()
  function rift(t: number) {
    const { scale } = view
    drawRift(ctx,atlas,t,(COURSE_TERMINAL.x-view.cam)*scale, COURSE_TERMINAL.y*scale,scale)
  }
  function hold(t: number,dt: number) {
    const actor = game.sim.player
    actor.land = Math.max(0, actor.land-dt)
    actor.strike = Math.max(0, actor.strike-dt)
    actor.refresh = Math.max(0, actor.refresh-dt)
    actor.dash = 0
    view.update(game.sim,dt)
    view.render(game.sim,false,{hideTerminalBadge:true,hideHints:true})
    rift(t)
  }
  function begin() {
    reset()
    hold(RIFT_TIME,0)
    plate.width = canvas.width
    plate.height = canvas.height
    capture.drawImage(canvas,0,0)
    bridge.preparePrintReturn()
    rift(RIFT_TIME)
    // Freeze the course once. Include the footprint, rising sparks and the arc
    // to the print head, with a margin for glow, in physical texture pixels.
    const { scale, width, height } = view
    const x = game.sim.player.x - view.cam, y = game.sim.player.y
    left = Math.max(0, Math.floor((Math.min(x, width / 2) - 104) * scale))
    top = Math.max(0, Math.floor(Math.min(y - 272, height / 2 - 72) * scale))
    patch.width = Math.min(canvas.width, Math.ceil((Math.max(x, width / 2) + 104) * scale)) - left
    patch.height = Math.min(canvas.height, Math.ceil((Math.max(y, height / 2) + 72) * scale)) - top
    audio.note(340,.132,.052,0,310,'triangle')
    audio.note(246,.23,.04,.17,219,'triangle')
    audio.note(590,.6,.042,.65,1174)
    audio.note(880,.52,.035,.77)
  }
  // Scan away the actual character sprite and leave the original room behind.
  function exposure(t: number) {
    const sim = game.sim
    const ctx = ink
    const { width, height } = patch
    ctx.drawImage(canvas, left, top, width, height, 0, 0, width, height)
    const x = sim.player.x-view.cam, y=sim.player.y
    const scan=S(.64,1.42,t)
    const h=y-136+scan*146
    ctx.save()
    ctx.setTransform(view.scale,0,0,view.scale,-left,-top)
    if(scan < 1){
      ctx.save()
      ctx.beginPath()
      ctx.rect(x-68,h,136,Math.max(0,y+9-h))
      ctx.clip()
      ctx.drawImage(plate, left, top, width, height, left/view.scale, top/view.scale, width/view.scale, height/view.scale)
      ctx.restore()
    }
    const intensity = S(.12,.58,t)*(1-S(1.47,1.92,t))
    ctx.globalCompositeOperation='lighter'
    ctx.globalAlpha=intensity
    glow(ctx,x,Math.min(y,h),61,'#3becffb5')
    ctx.strokeStyle='#97faff'
    ctx.lineWidth=2
    ctx.shadowColor='#08e7ff'
    ctx.shadowBlur=10
    ctx.beginPath()
    ctx.ellipse(x,y,41+6*Math.sin(t*9),9,0,0,Math.PI*2)
    ctx.stroke()
    ctx.fillStyle='#c9feff'
    ctx.fillRect(x-43,Math.min(h,y),86,2.7)
    ctx.shadowBlur = 0 // Blur the scan line once, never each individual spark.
    for(let i=0;i<67;i++){
      const n=i*13.47, u=(t*.93+i*.197)%1
      const a=1-u
      const xx=x+Math.cos(n+u*5.1)*(6+32*(1-u)+i%12)
      const yy=Math.min(h,y)-u*(58+i%57)
      ctx.globalAlpha = a*intensity
      if(i%8===0)star(ctx,xx,yy,4,'#c6fcff')
      else ctx.fillRect(xx,yy,1.6,2+4*u)
    }
    // Carry the light from the last footprint to the print head at the card centre.
    if (t > 1.21 && t < 2.18) {
      const pulse = S(1.21,1.46,t) * (1-S(1.82,2.18,t))
      for(let j=0;j<28;j++){
        const u=S(1.21+j*.012,1.78+j*.012,t)
        const arc=Math.sin(u*Math.PI)
        const px=x+(view.width*.5-x)*u+arc*(22+19*Math.sin(u*7+j*2.4))
        const py=y+(view.height*.5-y)*u+arc*11*Math.cos(u*7+j*2.4)
        ctx.globalAlpha=pulse*(1-j/32)
        if(!j)glow(ctx,px,py,48,'#39ecffba')
        star(ctx,px,py,j%7===0?6:2.4,'#c2faff')
      }
    }
    ctx.restore()
    stage.setScanPatch(patch, left, top)
  }
  function frame(t: number) {
    if(last<SCAN && t>=SCAN) audio.printing()
    if(last<4.38 && t>=4.38) {
      audio.note(1047,.91,.034)
      audio.note(1568,.79,.029,.11)
    }
    if(last<WIND && t>=WIND) audio.wind()
    if (t < 2.18) exposure(t)
    else if (last < 2.18) stage.setScanPatch(null)
    const presence = S(.02,.14,t)*(1-S(1.28,1.65,t))
    fault.style.opacity = String(presence)
    fault.style.translate = (t<.22 ? 2*Math.sin(137*t) : 0)+'px '+((1-presence)*6)+'px'
    const joke=S(4.39,4.67,t)*(1-S(6.07,6.4,t))
    line.style.opacity=String(joke)
    line.style.translate='0 '+((1-joke)*8)+'px'
    page.position.y=2.078+Math.sin(t*2.45)*.013
    page.rotation.y=0.09*Math.sin(t*1.93)
    breeze.update(t-WIND)
    stage.print(Math.max(0,t-SCAN),true,last < 0)
    last=t
  }
  return { begin, frame, hold, reset }
}
