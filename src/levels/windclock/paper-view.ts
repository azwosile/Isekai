import * as T from 'three'
import { ARCHIVE } from '../../world3d/tabletop-anchors.ts'
import { PRESERVE_AO_NORMAL_BLEND } from '../../world3d/gpu-ao.ts'
import { LIFT_TILE, WALL_TILE, type PaperField } from './papers.ts'
import { HISTORY_SIZE } from './rewind.ts'
import type { DeskWorld } from './desk.ts'

// All eight prints share the room atlas and one draw call, including the
// wall image. Values below are display RGB, like the WhiteTide shaders.
const vertexShader = /* glsl */ `
  attribute vec3 card;
  varying vec2 st;
  varying vec3 meta;
  varying float face;
  void main() {
    st=vec2(position.x+.5,.5-position.z);
    meta=card;
    face=normal.y;
    gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
  }
`
const fragmentShader = /* glsl */ `
  varying vec2 st;
  varying vec3 meta;
  varying float face;
  uniform sampler2D images, wall;
  uniform vec3 edge;
  uniform float clock, frost, wind, charge;
  float line(float d,float w) {
    float aa=max(.0015,.68*fwidth(d));
    return 1.-smoothstep(w-aa,w+aa,abs(d));
  }
  void main() {
    float id=meta.x;
    vec2 p=st-.5;
    vec2 q=abs(p);
    float d=min(.5-q.x,.5-q.y);
    bool lift=meta.y>.5 && meta.y<1.5;
    bool gate=meta.y>1.5;
    bool gold=lift;
    vec3 trim=gold ? vec3(1.,.765,.36) : edge;
    vec3 ink=vec3(.09,.20,.32);
    vec3 ivory=vec3(.994,.934,.803);
    vec2 cell=vec2(mod(id,8.),7.-floor(id/8.));
    vec2 paper=clamp((st-vec2(.041,.108))/vec2(.918,.837),.006,.994);
    vec3 pic=pow(max(texture2D(images,(paper+cell)/8.).rgb,vec3(0.)),vec3(.455));
    if(gate) pic=texture2D(wall,paper).rgb;
    vec3 c=mix(ink,pic,.84);
    if(gate) c=pic;
    if(st.y<.108||st.y>.945||q.x>.459)c=ivory;
    c=mix(c,ink,.48*line(st.y-.064,.0025)*step(q.x,.22));
    c=mix(c,trim,line(d-.013,.012));
    c=mix(c,ink,.47*line(d-.028,.0022));
    float tick=1.-smoothstep(.018,.024,q.x+abs(st.y-.064));
    c=mix(c,ink,tick);
    float pulse=.74+.22*sin(clock*3.+id);
    if(!gate && wind>.5 && !gold) {
      float v=line(p.y-.115+abs(p.x)*.85,.022)*step(q.x,.13);
      v+=line(p.y+.005+abs(p.x)*.85,.012)*step(q.x,.13);
      c=mix(c,mix(trim,vec3(1.),.34),clamp(v,0.,1.)*pulse);
    }
    if(gold) {
      vec2 r=(p-vec2(0.,.02))*vec2(1.,lift?.965:.65);
      float radius=length(r);
      float a=atan(r.y,r.x);
      float h=line(radius-.265,.006)+line(radius-.21,.003);
      h+=line(sin(6.*a),.12)*step(.215,radius)*step(radius,.248);
      h+=line(r.x,.009)*step(0.,r.y)*step(r.y,.177);
      h+=line(r.y-.56*r.x,.009)*step(0.,r.x)*step(r.x,.111);
      h+=1.-smoothstep(.021,.028,radius);
      c=mix(c,ink,.57*(1.-smoothstep(.25,.36,radius)));
      c=mix(c,vec3(1.,.857,.475),clamp(h,0.,1.));
      c+=vec3(.28,.155,.025)*exp(-abs(radius-.257)*22.)*(.6+charge);
    }
    if(!gate && frost>.5) {
      float s=sin(st.x*25.+st.y*16.);
      c=mix(c,vec3(.68,.875,1.),.42+.18*smoothstep(.6,.65,s));
      c+=vec3(.36,.55,.72)*(1.-smoothstep(.0,.083,d));
    }
    if(face<.9) c=mix(trim,ink,face<-.9?.48:.14);
    gl_FragColor=vec4(c,face>.9?.62:.91);
  }
`

const colors = [0xe2c489, 0xffafcb, 0x74f5f1, 0xffbf69, 0xc1ebff]
const winds = ['off', 'spring', 'summer', 'autumn', 'winter'] as const

export class PaperView {
  readonly group = new T.Group()
  readonly mat: T.ShaderMaterial
  private readonly batch: T.InstancedMesh
  private readonly matrix = new T.Object3D()
  private readonly history: T.LineSegments
  private readonly historyMat: T.ShaderMaterial
  private readonly path = new T.BufferAttribute(new Float32Array(3 * 3 * HISTORY_SIZE * 2), 3)
    .setUsage(T.DynamicDrawUsage)

  constructor(field: PaperField, images: T.Texture, wall: T.Texture) {
    const planes = new T.BoxGeometry(1, 1, 1)
    const data = field.papers.flatMap(p => [p.tile, p.tile === LIFT_TILE ? 1 : p.tile === WALL_TILE ? 2 : 0, +!!p.history])
    planes.setAttribute('card', new T.InstancedBufferAttribute(new Float32Array(data), 3))
    this.mat = new T.ShaderMaterial({
      vertexShader, fragmentShader,
      uniforms: {
        clock: { value: 0 }, images: { value: images }, wall: { value: wall },
        edge: { value: new T.Color() }, frost: { value: 0 }, wind: { value: 0 }, charge: { value: 0 },
      },
    })
    this.batch = new T.InstancedMesh(planes, this.mat, field.papers.length)
    this.batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.batch.frustumCulled = false
    this.batch.renderOrder = -3
    this.group.add(this.batch)
    const dashed = new T.BufferGeometry().setAttribute('position', this.path)
    dashed.setDrawRange(0, 0)
    this.historyMat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, ...PRESERVE_AO_NORMAL_BLEND,
      uniforms: { alpha: { value: 0.96 } },
      vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'uniform float alpha;void main(){gl_FragColor=vec4(1.,.82,.47,alpha);}',
    })
    this.history = new T.LineSegments(dashed, this.historyMat)
    this.history.frustumCulled = false
    this.group.add(this.history)
  }

  update(desk: DeskWorld) {
    const { field } = desk
    const state = winds.indexOf(field.wind)
    const u = this.mat.uniforms
    u.clock!.value = desk.clock
    u.wind!.value = state
    u.frost!.value = +(field.wind === 'winter')
    u.charge!.value = +(field.lift.reversing || field.lift.phase === 'hold' || field.lift.canRewind)
    ;(u.edge!.value as T.Color).setHex(colors[state]!).convertLinearToSRGB()
    this.historyMat.uniforms.alpha!.value = desk.progress.watch ? 0.96 : 0.45
    const o = this.matrix
    let next = 0
    for (let i = 0; i < field.papers.length; i++) {
      const p = field.papers[i]!
      if (!p.visible) {
        o.position.set(0, -10, 0)
        o.rotation.set(0, 0, 0)
        o.scale.set(0, 0, 0)
        o.updateMatrix()
        this.batch.setMatrixAt(i, o.matrix)
        continue
      }
      const { x, z, yaw, tilt } = p.now
      const wall = p.tile === WALL_TILE
      const w = wall ? ARCHIVE.wall.w : p.config.w
      const d = wall ? ARCHIVE.wall.h : p.config.d
      const thickness = p.frozen ? 0.017 : 0.008
      o.position.set(x, p.top - thickness * 0.5, z)
      o.rotation.set(p.frozen ? 0 : tilt, yaw, 0, 'YXZ')
      o.scale.set(w, thickness, d)
      o.updateMatrix()
      this.batch.setMatrixAt(i, o.matrix)
      const h = p.history
      if (!h || p.frozen) continue
      const range = h.fallRange()
      if (!range) continue
      for (let k = range.start; k < range.end; k++) {
        const a = h.at(k), b = h.at(k + 1)
        const ox = w * 0.405, oz = d * 0.31
        this.path.setXYZ(next++, a.x + ox, a.y + 0.008, a.z + oz)
        this.path.setXYZ(next++, a.x + ox + (b.x - a.x) * 0.56, a.y + 0.008 + (b.y - a.y) * 0.56, a.z + oz + (b.z - a.z) * 0.56)
      }
    }
    this.batch.instanceMatrix.needsUpdate = true
    this.history.visible = next > 0
    this.history.geometry.setDrawRange(0, next)
    if (next) this.path.needsUpdate = true
  }
}
