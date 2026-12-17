import {
  WebGLRenderer,
  Scene,
  PerspectiveCamera,
  OrthographicCamera,
  BoxGeometry,
  PlaneGeometry,
  Mesh,
  MeshToonMaterial,
  MeshBasicMaterial,
  DirectionalLight,
} from 'three'
export function mount(canvas, single) {
  const gl = new WebGLRenderer({ canvas })
  const scene = new Scene(),
    camera = new PerspectiveCamera(45, 16 / 9, 0.1, 50)
  camera.position.z = 5
  const cube = new Mesh(new BoxGeometry(), new MeshToonMaterial({ color: 0x56f5cb }))
  cube.rotation.set(0.4, 0.5, 0)
  const light = new DirectionalLight(0xffffff, 3)
  light.position.set(2, 3, 4)
  scene.add(cube, light)
  const flat = new Scene(),
    ortho = new OrthographicCamera(-320, 320, 180, -180, 0.1, 10)
  ortho.position.z = 1
  flat.add(new Mesh(new PlaneGeometry(84, 84), new MeshBasicMaterial({ color: 0x56f5cb })))
  return (is2D = false) => {
    gl.setViewport(0, 0, canvas.width, canvas.height)
    if (is2D && single) gl.render(flat, ortho)
    else gl.render(scene, camera)
  }
}
