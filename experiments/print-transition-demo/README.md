# 相纸升维 · 蓝光云图 2D→3D 打印过渡演示（`experiments/print-transition-demo/`）

本目录保存 **Side Question: 2D to 3D Printing Transition Idea** 的完整工程源码与可复用着色器组件。自包含的 5 层蓝光打印特效模块 `print-fx.ts` 已同步集成至主线 [`src/world3d/print-fx.ts`](../../src/world3d/print-fx.ts)（仅依赖 `three`，通过严格 `tsc --noEmit` 与 [`src/world3d/print-fx.test.ts`](../../src/world3d/print-fx.test.ts) 守护）。

> **离线可玩成品**：已预打包的单页离线实机演示位于 [`public/demos/print-transition-demo.html`](../../public/demos/print-transition-demo.html)（`8.20 MiB` / `8,596,691 B`，开发服访问 `/demos/print-transition-demo.html`）。

## 5 层蓝光云图打印特效（`print-fx.ts`）

1. **底层实化 NPR 着色器（`makePrintableSylviaNPRMaterial`）**：带 FBM 云波起伏的垂直裁剪面、约 `1.5 cm` 冰白→青蓝发光固化切面、尾随淡出的微弱打印层纹，以及成型后的向下微光扫过。
2. **双 pass 蓝青全息云图外壳**：共享同一套骨骼的孪生 `SkinnedMesh`（先 `depthWrite` 预通道遮挡内部重叠结构，再叠加 Fresnel 边缘光 + 流动 FBM 云图 + 细密蓝图扫描线），仅在扫描环上方显现。
3. **面积加权表面点云（`~2,800` 粒 `THREE.Points`）**：从绑定姿态网格表面均匀采样，随云图从纸面旋升聚拢到轮廓，在扫描环逼近时亮起并于固化后淡出。
4. **贴合轮廓的水平扫描光环**：随鞋底 → 百褶裙 → 薄荷青披肩 → 面部渐变眼 → 呆毛尖自动收窄半径，带旋转虚线刻度、内层云图干涉面与 4 缕淡蓝导引光束。
5. **相纸投影阵 + 青蓝溢光 + 云雾粒子 + 呆毛尖星尘收束**：并附带可开关的轻柔 Web Audio 晶体上升与成型音效。

## 目录结构

| 文件 | 职责 |
| :--- | :--- |
| `print-fx.ts` | 可复用 5 层蓝光云图打印特效组件（导出 `createPrintUniforms`、`makePrintableSylviaNPRMaterial`、`BlueCloudPrintFX`） |
| `scene2d.ts` | `1280×720` Canvas 2D 庭院（晴金 / 初雪双天色）与原地溶解的淡蓝扫描线锚影 |
| `main.ts` / `template.html` | 像素级对齐的一镜拉远镜头（`object-fit: cover` 等效距 + 无奇点 `cam.up` 插值）、双档交叠节奏与 `0%–100%` 逐帧滑块 HUD |
| `build.mjs` | `esbuild` 单页离线打包脚本（复用 `../modern-room/` 与 `../season-ac-demo/assets2d.json`，默认输出至 `../../public/demos/print-transition-demo.html`） |
| `verify.mjs` | Playwright 无头浏览器 `file://` 离线 + 本地 HTTP 巡检与 13 帧关键节点截图脚本 |

## 如何在小型 3D 打印机与终局巨型 3D 打印机中复用 `print-fx.ts`

主线 3D 场景可直接从 [`src/world3d/print-fx.ts`](../../src/world3d/print-fx.ts) 导入：

```ts
import {
  BlueCloudPrintFX,
  createPrintUniforms,
  makePrintableSylviaNPRMaterial,
} from './print-fx.ts'

const shared = createPrintUniforms()
// 1. 将目标角色的 SkinnedMesh 材质替换为 makePrintableSylviaNPRMaterial(..., shared)
// 2. 传入角色根节点与缩放比例：
//    - 桌面迷你 3D 打印机 / 相纸原地升维：figurineScale 对应约 18–19 cm Q 版高度
//    - 房角终局巨型 3D 打印机：传入全尺寸比例（如 1.0），自动按模型包围盒重算 worldHeight
const fx = new BlueCloudPrintFX(characterRoot, figurineScale, shared)
scene.add(fx.group)

// 3. 在渲染循环或 0%–100% 审看滑块中确定性求值（p ∈ [0, 1]）：
fx.apply(progress, elapsedSeconds, anchorPosition, anchorYaw)
```

> `p <= 0.001` 时角色隐藏且关闭特效；`p >= 0.999` 时自动关闭裁剪回到纯净白潮 NPR 材质，无额外运行时开销。

## 操作说明

- **2D 庭院**：`A / D` 移动 · `Space / W / ↑` 跳跃 · 靠近终端按 **`E`** 触发原地蓝光打印进 3D
- **3D 桌面**：`WASD` 移动 · `Shift` 轻跑 · `Space` 轻跳 · 鼠标拖拽旋转视角 / 滚轮缩放 · 靠近相片按 **`E`** 潜回 2D 锚影
- **审看与双档节奏**：默认自动双档（首次 **`2.2s`** 完整赏析 → 后续 **`1.1s`** 快切，可手动锁定）；拖动 `0%–100%` 滑块或点快捷节点（`0% / 24% / 48% / 70% / 90% / 100%`）可暂停并 360° 绕看
- **快捷键**：`R` 重置回 2D · `V` 切 2D 天色（晴金 / 初雪）· `C` 切 3D 房间四套光色（默认月蓝·午夜）· `H` 隐藏界面

## 重建与巡检

- **从源码重新打包**（可选）：需提供未入库的 `~8 MB` 白潮公寓网格缓存 `surfaces.bin`（及同目录 `surfaces.json`），详见 [`experiments/modern-room/README.md`](../modern-room/README.md)：
  ```powershell
  cd experiments/print-transition-demo
  npm install
  $env:SURFACES_BIN = "<path-to-your>/surfaces.bin"
  npm run build
  ```
- **运行 Playwright 巡检**（可选）：
  ```powershell
  cd experiments/print-transition-demo
  npm run verify
  ```
  支持 `HTML_PATH` 与 `SHOT_DIR` 环境变量（默认截图输出至 `dist/shots/`）。
