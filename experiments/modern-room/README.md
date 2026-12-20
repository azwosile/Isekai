# 现代午夜公寓与客厅巨型相片桌（`experiments/modern-room/`）

本目录保存 3D 午夜公寓（白潮公寓：卧室 + 门洞 + 扩展客厅 + 巨型相片桌 + 角落巨型 3D 打印机）实机演示的模块化 TypeScript / GLSL 源码快照。主线架构规范与两阶段（第一人称开场 -> 第三人称 15–20 cm Q 版桌面手办）锚点接口已同步提取至 [`src/world3d/tabletop-anchors.ts`](../../src/world3d/tabletop-anchors.ts)。

> **离线可玩成品**：已预打包的单页离线实机演示位于 [`public/demos/modern-room-explore.html`](../../public/demos/modern-room-explore.html)（开发服访问 `/demos/modern-room-explore.html`）。本源码快照刻意**不包含** 8 MB 原始几何二进制缓存 `surfaces.bin`、`dist/` 构建产物与 `node_modules/`，以保持主仓库体积轻量化。

主线房间在 `walk-space.ts` 的默认碰撞列表上追加[北墙柜体](../../src/world3d/archive-collision.ts)，同时用于角色移动与相机射线。独立公寓演示沿用默认列表，未摆放柜体的区域仍可通行。

## 模块结构

| 模块 | 职责 |
| :--- | :--- |
| `explore.ts` / `explore.html` | 第一人称自由探索交互、鼠标/WASD 漫游、点击寻路、镜头机位切换、相片拾取弹窗与 4 套配光切换 |
| `apartment.ts` / `surface-map.ts` / `occlusion.ts` | 卧室、玄关、门洞与房间基础几何组装、表面材质编码与遮挡剔除 |
| `living-room.ts` / `living-solids.ts` | 扩展客厅主体结构、实心碰撞盒与动线通道 |
| `lounge-window.ts` / `lounge-furnish.ts` | 客厅大落地窗、月光投射框架与沙发/茶几/落地灯软装 |
| `photo-table.ts` / `tabletop-anchors.ts` | 客厅中央 `4.4 m × 2.05 m` 巨型相片桌（桌面高 `0.827 m`）、拍立得相机、怀表、台灯、迷你 3D 打印机、3 个中心相纸槽及角落巨型 3D 打印机斜坡对接锚点 |
| `walk-space.ts` / `walk-decor.ts` / `walk-friend.ts` | 平面碰撞滑动、自动寻路、装饰陈设与桌面比例人形参考 |
| `roomLight.ts` / `roomSun.ts` / `roomGlow.ts` | 白潮绘本室内光影管线、阴影投射、四色板（青瓷/琥珀/月蓝/蔷薇）与点光源晕染 |
| `interior.glsl` / `bounce.glsl` / `finishes.glsl` / `leaves.glsl` | 室内漫反射弹射、拉丝金属/木纹/织物微质感与窗外树影 GLSL 片段 |
| `adapt.mjs` / `explore-build.mjs` / `explore-test.mjs` / `prints.mjs` | 由基础光影源码派生的室内版本生成脚本、单页打包器、Playwright 自动化巡检与相纸图集生成器 |

## 类型检查与主线复用

- **直接复用锚点数据**：主线 3D 场景请直接从 `src/world3d/tabletop-anchors.ts` 导入 `TABLETOP_BOUNDS` 与 `TABLETOP_ANCHORS`（已由 `src/world3d/tabletop-anchors.test.ts` 纳入主线 `npm run check` 单测守护）。
- **独立快照类型检查**（可选，需在本目录安装依赖）：
  ```powershell
  cd experiments/modern-room
  npm install
  npm run typecheck
  ```
- 若需从源码重新生成单页离线包 `Explore.html`，需先补齐原始网格缓存 `surfaces.bin` 与参考帧 `dist/reference/`；日常预览与联调可直接打开 [`public/demos/modern-room-explore.html`](../../public/demos/modern-room-explore.html)。
