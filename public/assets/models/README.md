# 3D 角色模型资产目录（`public/assets/models/`）

本目录存放面向 Web 运行时的轻量化 glTF/GLB 角色模型，供 Three.js `GLTFLoader` 直接加载，随 Vite `public/` 静态资源同步发布。

## `sylvia-q-ep4-web.glb` — 希尔薇娅 Q 版（EP4 Web 轻量化版本）

面向 3D 客厅巨型相片桌（第三人称 15–20 cm 桌面手办阶段）与实机试装展示的 Web 级标准 glTF 2.0 / GLB 模型，零外部运行时依赖，全部贴图均已内嵌为 WebP。

### 核心规格

| 指标 | 实测参数 |
| :--- | :--- |
| 文件体积 | `3.89 MB`（`4,078,768` bytes） |
| glTF 版本 / 扩展 | glTF 2.0（`EXT_texture_webp`、`KHR_materials_specular`） |
| 网格与面数 | 3 个蒙皮网格，合计 **103,529 tris** |
| — `Sylvia Head`（`head`） | `51,054` tris |
| — `Sylvia Outfit`（`outfit`） | `47,365` tris |
| — `Sylvia Body`（`body`） | `5,110` tris |
| 骨骼数量 | **40** 根骨骼（单 `Skin`，根节点 `Sylvia_Q_EP4_Rig` -> `Root`） |
| 弹簧骨（Spring Bones） | **18** 根（运行时二阶阻尼驱动，见下表） |
| 内置动画片段（4 条） | `Idle`（2.4 s）、`Walk`（0.8 s）、`Jump`（1.0 s）、`Interact`（1.2 s） |
| 内嵌贴图（WebP） | `Sylvia_Head_RoseBlue_1K`（`1024×1024`）、`Sylvia_Q_Outfit_1K`（`1024×1024`）、`Sylvia_Q_Body_512`（`512×512`） |
| 桌面手办目标比例 | **18.1 cm**（`0.181 m`；原始 glTF 绑定高度约 `1.541 m`，按 `0.181 / 1.5405 ≈ 0.1175` 统一缩放） |

### 18 根弹簧骨清单

- **后发束（9 根）**：`Hair1_L` / `Hair2_L` / `Hair3_L`、`Hair1_C` / `Hair2_C` / `Hair3_C`、`Hair1_R` / `Hair2_R` / `Hair3_R`
- **呆毛 / 卷发（3 根）**：`Curl1` / `Curl2` / `Curl3`
- **披肩丝带（6 根）**：`Ribbon1_L` / `Ribbon2_L` / `Ribbon3_L`、`Ribbon1_R` / `Ribbon2_R` / `Ribbon3_R`

### Three.js 接入示例

```ts
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import * as THREE from 'three'

const loader = new GLTFLoader()
const gltf = await loader.loadAsync(`${import.meta.env.BASE_URL}assets/models/sylvia-q-ep4-web.glb`)

const model = gltf.scene
const box = new THREE.Box3().setFromObject(model)
const rawHeight = Math.max(0.001, box.max.y - box.min.y)
const targetHeight = 0.181 // 18.1 cm 桌面手办比例
model.scale.setScalar(targetHeight / rawHeight)

const mixer = new THREE.AnimationMixer(model)
const idleClip = THREE.AnimationClip.findByName(gltf.animations, 'Idle')
if (idleClip) mixer.clipAction(idleClip).play()
```

### 配套实机试装演示

- 浏览器实机预览：[`public/demos/sylvia-q-preview.html`](../../demos/sylvia-q-preview.html)（开发服访问 `/demos/sylvia-q-preview.html`，支持四套配光、4 条动画切换、18 cm 桌面手办比例切换与 18 根头发/丝带物理开关）。
