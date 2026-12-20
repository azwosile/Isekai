# 四季回廊 · 空调跨维演示 单解房间重做版（`experiments/season-ac-demo/`）

本目录保存 `四季回廊 单解房间重做版`（拍立得自拍入画、帧缓冲人像、无二段跳与六章共 8 间单屏单解房的四季跳台）的完整 TypeScript 源码、2D 图集与单页打包脚本。确定性 2D 关卡核心与 41 项单元测试已同步集成至主线 [`src/world2d/season-course.ts`](../../src/world2d/season-course.ts) 与 [`src/world2d/season-course.test.ts`](../../src/world2d/season-course.test.ts)，主线规则见 [02 · 玩法机制与跨维设计](../../docs/02-玩法机制与跨维设计.md)，早期重做笔记归档在 [10 · 四季回廊垂直层次重排设计](../../docs/archive/10-四季回廊垂直层次重排设计.md)。

> **离线可玩成品**：已预打包的单页离线实机演示位于 [`public/demos/season-ac-demo.html`](../../public/demos/season-ac-demo.html)（`8.27 MiB` / `8,667,741 B`，开发服访问 `/demos/season-ac-demo.html`）。

## 目录结构

| 文件 | 职责 |
| :--- | :--- |
| `season-course.ts` | 确定性 2D 四季平台引擎（严格单跳 + 1 次可刷新空中冲刺 + 挥斩/下劈风铃 + 四季瞬切 + 房间入口检查点） |
| `season-rooms/` | 六章共 8 间单解房定义、房间 builder 类型与作者输入控制器（测试/复现用） |
| `season-course.test.ts` | 41 项确定性单测（规则、结构不变量、逐房双风格、8 房串联×2、24 项反切季 probe） |
| `renderer2d.ts` | Canvas 2D 四季单屏锁房渲染器（晴/雪/花瓣/风轨/冰障与拍立得实时画面同步） |
| `world3d.ts` | 复用 [`../modern-room/`](../modern-room/) 与 [`../../src/world3d/tabletop-anchors.ts`](../../src/world3d/tabletop-anchors.ts) 的 3D 巨型相片桌、拍立得自拍取景与 Q 版希尔薇娅控制 |
| `main.ts` / `template.html` | 跨维状态衔接（拿遥控器 → 拍空调入画 → 镜头前自拍入画 → 6 章 2D → 高处终点小型打印机返桌）与单页壳体 |
| `assets2d.json` | 2D 四季背景与材质 WebP Data URL 图集（约 `1.91 MiB`，仅含 `sky / frost / mini / ruins / stone` 5 张自包含贴图） |
| `build.mjs` | `esbuild` 单页离线打包脚本（默认输出至 `../../public/demos/season-ac-demo.html`） |
| `verify-six-chapter.mjs` | 单解房间重做版离线 HTML 的 Playwright 无头 smoke：`file://` 加载、实际切入 2D、逐房进入 8 房、1280×720 终端视图与 0 页面报错 |
| `verify-e2e.mjs` | **v2 历史流程**的 Playwright 巡检（旧坐标，未迁到六章增强版）；用 `npm run verify:legacy-v2` 运行，仅作历史参考 |

## 重建与测试

- **运行确定性关卡单测**（无需外部缓存）：
  ```powershell
  # 方式 1：从仓库根目录运行全量主线检查（含 src/world2d/season-course.test.ts）
  npm run check

  # 方式 2：仅运行本目录单测
  node --test experiments/season-ac-demo/season-course.test.ts
  ```

- **从源码重新打包离线 HTML**（可选）：
  与 [`experiments/modern-room/README.md`](../modern-room/README.md) 一致，约 `8 MB` 的白潮公寓原始几何缓存 `surfaces.bin`（及其同目录 `surfaces.json`）刻意未入库。需先在本地准备好该缓存，并通过 `SURFACES_BIN` 指定路径（若 `surfaces.json` 不在同一目录，可额外设置 `SURFACES_JSON`）：
  ```powershell
  cd experiments/season-ac-demo
  npm install
  $env:SURFACES_BIN = "<path-to-your>/surfaces.bin"
  npm run build
  ```

- **运行六章增强版浏览器 smoke**（可选，需本机 Chrome/Edge；可用 `CHROME_PATH` 指定浏览器）：
  ```powershell
  cd experiments/season-ac-demo
  npm run verify
  ```
  可用 `HTML_PATH` 覆盖待测文件，用 `SHOT_DIR` 保存截图。`verify-e2e.mjs` 的旧 v2 流程没有随新六章地图更新，不再作为当前验收门禁。
