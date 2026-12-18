# 3D 角色模型资产目录（`public/assets/models/`）

本目录存放面向 Web 运行时的轻量化 glTF/GLB 角色模型，供 Three.js `GLTFLoader` 直接加载，随 Vite `public/` 静态资源同步发布。

## `sylvia-q-ep4-web.glb` — 希尔薇娅 Q 版（EP4 Web 轻量化版本）

面向 3D 客厅巨型相片桌（第三人称 15–20 cm 桌面手办阶段）与实机试装展示的 Web 级标准 glTF 2.0 / GLB 模型，零外部运行时依赖，全部贴图均已内嵌为 WebP。

### 核心规格

| 指标 | 实测参数 |
| :--- | :--- |
| 文件体积 | `4.08 MB`（`4,078,768` bytes） |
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

---

## `sylvia-full-high.glb` / `sylvia-full-low.glb` — 希尔薇娅等身大（EP6 Web 双档版本）

面向开场自拍/镜面、半身跨缝 3D 侧与终局超大 3D 打印机回归的原创等身大模型（EP6 白潮回廊管线导出，启用 `EXT_meshopt_compression` 压缩）。**注意**：两档 GLB 均依赖自定义显示 sRGB 白潮 NPR 着色器，请通过 [`src/world3d/sylvia-full.ts`](../../../src/world3d/sylvia-full.ts) 加载；用通用 GLB 查看器单独打开仅显示基础材质。

### 核心规格

| 指标 | 高清档（`sylvia-full-high.glb`） | 轻量档（`sylvia-full-low.glb`） |
| :--- | :---: | :---: |
| 文件体积 | `4.79 MB`（`4,786,056` bytes） | `2.39 MB`（`2,389,004` bytes） |
| 三角面 | `136,294` tris | `69,686` tris |
| 人物主通道绘制 | `7` draw calls | `7` draw calls |
| glTF 扩展 | glTF 2.0（`EXT_meshopt_compression`） | glTF 2.0（`EXT_meshopt_compression`） |
| 骨骼数量 | **76** 根（`Root` + 75 根蒙皮骨骼，每点最多 4 权重；源工程 96 网格 / 128,130 顶点） | 同左 |
| 表情与口型 | **13** 种命名形变（`smile / happy / sad / serious / surprise / aa / ih / ou / ee / oh / blinkL / blinkR / up`）+ 着色器视线偏移 `lookX / lookZ`（`[-1, 1]`） | 同左 |
| 内置动画 | `Wave` Clip 总长 `2.5 s`（`pose()` 滑杆采样前 `0.72 s`） | 同左 |
| 原始高度与缩放 | 原始绑定高度约 `1.196 m`：等身 `1.72 m` 按 `1.72 / 1.196` 缩放；桌面 `18.1 cm` 按 `0.181 / 1.196` 缩放 | 同左 |

### Three.js 接入示例

```ts
import {
  getSylviaFullModelUrl,
  loadSylviaFull,
  resolveSylviaFullScale,
  selectSylviaFullTier,
} from '../../../src/world3d/sylvia-full.ts'

const tier = selectSylviaFullTier(window.innerWidth) // < 780px 默认 low
const url = getSylviaFullModelUrl(tier, import.meta.env.BASE_URL)
const hero = await loadSylviaFull(url) // 在白潮场景中可传入 { paint: light.paint, common }

hero.root.scale.setScalar(resolveSylviaFullScale(1.72))
hero.face({ smile: 0.6, blinkR: 1, lookX: -0.15 })
hero.pose(0.8)
scene.add(hero.root)

// 释放资源时调用：scene.remove(hero.root); hero.dispose()
```

### 配套实机演示

- 角色试光：[`public/demos/sylvia-full-studio.html`](../../demos/sylvia-full-studio.html)（`10.27 MB`，表情/口型/视线/色板/挥手/双档切换）
- 早期公寓试装：[`public/demos/sylvia-full-room.html`](../../demos/sylvia-full-room.html)（`14.66 MB`，含 `18.1 cm` / `1.72 m` 切换；**注：内嵌早期卧室/书桌快照，不含扩建的客厅巨型相片桌**）
- 白潮回廊试跑：[`public/demos/sylvia-full-whitetide.html`](../../demos/sylvia-full-whitetide.html)（`10.33 MB`，WASD 移动、挥手与四色板）
