# 3D 角色模型资产目录（`public/assets/models/`）

本目录存放面向 Web 运行时的轻量化 glTF/GLB 角色模型，供 Three.js `GLTFLoader` 直接加载，随 Vite `public/` 静态资源同步发布。

## `sylvia-q-ep4-web.glb` — 希尔薇娅 Q 版（EP4 Web 轻量化版本）

面向 3D 客厅巨型相片桌（第三人称 15–20 cm 桌面手办阶段）与实机试装展示的 Web 级标准 glTF 2.0 / GLB 模型，零外部运行时依赖，全部贴图均已内嵌为 WebP。

### 核心规格

| 指标 | 实测参数 |
| :--- | :--- |
| 文件体积 | `4.04 MiB`（`4,239,784` bytes；较 35.32 MB 原始细化 GLB 瘦身 `-88.0%`） |
| glTF 版本 / 扩展 | glTF 2.0（`EXT_texture_webp`、`KHR_materials_specular`，无 Draco/Meshopt 外部解码依赖） |
| 网格与面数 | 3 个蒙皮网格（静态形变已烘焙，补齐头顶发片裂口、清除鼻尖游离鼻孔碎岛并柔顺鼻尖、柔顺发丝自定义法线并剔除全遮挡内腔素体面），合计 **101,597 tris** |
| — `Sylvia Head`（`head`） | `51,018` tris（`aoMask = 0.0`） |
| — `Sylvia Outfit`（`outfit`） | `47,364` tris（`aoMask = 0.25`） |
| — `Sylvia Body`（`body`） | `3,215` tris（`aoMask = 0.08`，单面 `FrontSide`） |
| 骨骼数量 | **56** 根骨骼（单 `Skin`：原 40 骨 + 8 根肢体扭转骨 `ThighTwist/ShinTwist/UpperArmTwist/ForearmTwist_L/R` + 8 根 IK 控制骨 `CTRL_Foot/Knee/Hand/Elbow_L/R`） |
| 弹簧骨（Spring Bones） | **18** 根（`Hair1-3_L/R` 与 `Ribbon1-3_L/R` 已在待机/走/跑/起步/急停轨道中烘焙摆动；运行时经 `restorePrePostBlendQ` 防漂移叠合微惯性与 `Curl1-3` / `Hair1-3_C` 弹簧摆动） |
| 内置动画片段（9 条真实多帧 Clip） | `Q_Idle_Enhanced`（3.00 s，73 帧）、`Q_Walk_Enhanced`（1.00 s，25 帧）、`Q_Run_Enhanced`（0.67 s，17 帧）、`Q_Start_Run`（0.75 s，19 帧）、`Q_Stop_Run`（0.75 s，19 帧）、`Q_Turn_L`（1.00 s，25 帧）、`Q_Turn_R`（1.00 s，25 帧）、`Q_Jump_Enhanced`（1.25 s，31 帧）、`Q_Interact_Enhanced`（1.50 s，37 帧） |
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
const idleClip = THREE.AnimationClip.findByName(gltf.animations, 'Q_Idle_Enhanced')
if (idleClip) mixer.clipAction(idleClip).play()
```

### 配套实机试装与 9 动作演示

- 56 骨 9 动作轻量离线演示：[`public/demos/sylvia-q-motion.html`](../../demos/sylvia-q-motion.html)（`3.92 MB`，开发服访问 `/demos/sylvia-q-motion.html`，GZIP 内嵌轻量 Web GLB，支持 9 动作切换、拖拽旋转缩放、倍速与暂停）。
- 早期 18 cm 书桌试装预览：[`public/demos/sylvia-q-preview.html`](../../demos/sylvia-q-preview.html)（开发服访问 `/demos/sylvia-q-preview.html`，保留早期 40 骨 / 4 动作书桌试装快照）。

---

## `sylvia-full-high.glb` / `sylvia-full-low.glb` — 希尔薇娅等身大（EP6 Web 双档版本）

面向开场自拍/镜面、半身跨缝 3D 侧与终局超大 3D 打印机回归的原创等身大模型（EP6 白潮回廊管线导出，启用 `EXT_meshopt_compression` 压缩）。**注意**：两档 GLB 均依赖自定义显示 sRGB 白潮 NPR 着色器，请通过 [`src/world3d/sylvia-full.ts`](../../../src/world3d/sylvia-full.ts) 加载；用通用 GLB 查看器单独打开仅显示基础材质。

### 核心规格

| 指标 | 高清档（`sylvia-full-high.glb`） | 轻量档（`sylvia-full-low.glb`） |
| :--- | :---: | :---: |
| 文件体积 | `4.49 MiB`（`4,713,100` bytes） | `2.38 MiB`（`2,494,848` bytes） |
| 三角面 | `129,194` tris（`legMask` 剔除 `15,250` 处靴袜/胸腰/手套内遮挡皮肤面；精修鼻梁/鼻底人中弧线并清理错位鼻线贴图、脸部球面+鼻脊融合自定义法线、眼部 UV 钳制并补齐 `happy` 形态键、`Pin` 金属件平滑着色） | `74,182` tris（`legMask` 剔除 `15,250` 处遮挡皮肤面，静态 `Cloth↔Skin` 穿模下降 `90.3%`，`Pin` 精简至 `1,475` 面） |
| 人物主通道绘制 | `7` draw calls | `7` draw calls |
| glTF 扩展 | glTF 2.0（`EXT_meshopt_compression`） | glTF 2.0（`EXT_meshopt_compression`） |
| 骨骼数量 | **76** 根（`Root` + 75 根蒙皮骨骼，每点最多 4 权重；源工程 96 网格 / 128,130 顶点） | 同左 |
| 表情与口型 | **13** 种命名形变（`smile / happy / sad / serious / surprise / aa / ih / ou / ee / oh / blinkL / blinkR / up`）+ 着色器视线偏移 `lookX / lookZ`（`[-1, 1]`） | 同左 |
| 内置动画（3 条） | `Wave`（`2.5 s`，15 轨，`pose()` 采样前 `0.72 s`）、`Walk_Test`（`1.0 s`，74 轨，步距锁相 `1.27 m/s`）、`Run_Test`（`0.67 s`，74 轨，步距锁相 `2.85 m/s`；后两条均含 `Hips.translation` 与 18 根发丝/飘带烘焙摆动） | 同左 |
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
hero.pose(0.8) // 或经 hero.clips 读取 Walk_Test / Run_Test 进行同步相位混合（见 src/world3d/ep6-actor.ts）
scene.add(hero.root)

// 释放资源时调用：scene.remove(hero.root); hero.dispose()
```

### 配套实机演示

- 角色试光：[`public/demos/sylvia-full-studio.html`](../../demos/sylvia-full-studio.html)（`10.27 MB`，表情/口型/视线/色板/挥手/双档切换）
- 早期公寓试装：[`public/demos/sylvia-full-room.html`](../../demos/sylvia-full-room.html)（`14.66 MB`，含 `18.1 cm` / `1.72 m` 切换；**注：内嵌早期卧室/书桌快照，不含扩建的客厅巨型相片桌**）
- 白潮回廊光影参考：[`public/demos/sylvia-full-whitetide.html`](../../demos/sylvia-full-whitetide.html)（`10.33 MB`，`L` 光影对比、光源高度、挥手与四色板）
- 全屋客厅漫游：[`public/demos/sylvia-full-living-roam.html`](../../demos/sylvia-full-living-roam.html)（`11.69 MB`，扩建客厅 + 巨型相片桌 + 64 相片检视 + 双档显存释放）
- 步态交互检查台：[`public/demos/sylvia-full-motion.html`](../../demos/sylvia-full-motion.html)（`10.43 MB`，正交四视角、步行 `1.27 m/s` / 小跑 `2.85 m/s` 慢放逐帧与地面步距标尺）
- 白潮回廊实机试走：[`public/demos/sylvia-full-field.html`](../../demos/sylvia-full-field.html)（`10.50 MB`，8s 自动运镜 + `WASD` / `Shift` 小跑 + 触屏摇杆）
