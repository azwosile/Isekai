# 四季回廊 · 空调跨维演示 v2（`experiments/season-ac-demo/`）

本目录保存 `四季回廊 v2`（**拍立得自拍入画 + 真实帧缓冲人像 + 严格无二段跳 + 6 段四季《汐》跳台**）的完整 TypeScript 源码、2D 图集与单页打包脚本。确定性 2D 关卡核心与 6 项单元测试已同步集成至主线 [`src/world2d/season-course.ts`](../../src/world2d/season-course.ts) 与 [`src/world2d/season-course.test.ts`](../../src/world2d/season-course.test.ts)。

> **离线可玩成品**：已预打包的单页离线实机演示位于 [`public/demos/season-ac-demo.html`](../../public/demos/season-ac-demo.html)（`7.93 MiB` / `8,318,878 B`，开发服访问 `/demos/season-ac-demo.html`）。

## 目录结构

| 文件 | 职责 |
| :--- | :--- |
| `season-course.ts` | 确定性 2D 六段四季《汐》平台引擎（严格单跳 + 1 次可刷新空中冲刺 + 挥斩/下劈风铃 + 四季瞬切） |
| `season-course.test.ts` | 6 项确定性单测（无二段跳断言、双极性陷阱、沉莲/脆叶/藤蔓铃/顺风气流、拍前锁定、双模式 6/6 全通） |
| `renderer2d.ts` | Canvas 2D 四季分层渲染器（晴/雪/花瓣/风轨/冰障/守卫与拍立得实时画面同步） |
| `world3d.ts` | 复用 [`../modern-room/`](../modern-room/) 与 [`../../src/world3d/tabletop-anchors.ts`](../../src/world3d/tabletop-anchors.ts) 的 3D 巨型相片桌、拍立得自拍取景与 Q 版希尔薇娅控制 |
| `main.ts` / `template.html` | 跨维状态衔接（拿遥控器 → 拍空调入画 → 镜头前自拍入画 → 6 段 2D → 终点小型打印机返桌）与单页壳体 |
| `assets2d.json` | 2D 四季背景与材质 WebP Data URL 图集（约 `1.91 MiB`，仅含 `sky / frost / mini / ruins / stone` 5 张自包含贴图） |
| `build.mjs` | `esbuild` 单页离线打包脚本（默认输出至 `../../public/demos/season-ac-demo.html`） |
| `verify-e2e.mjs` | Playwright 无头浏览器 `file://` 离线 + 本地 HTTP 端到端巡检脚本（截图默认输出至 `dist/shots/`） |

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

- **运行 Playwright 端到端巡检**（可选，需本机已安装 Chrome 或 Playwright Chromium）：
  ```powershell
  cd experiments/season-ac-demo
  npm run verify
  ```
  可通过环境变量 `HTML_PATH` 覆盖待测文件，通过 `SHOT_DIR` 覆盖截图输出目录（默认 `dist/shots/`，已加入 `.gitignore`）。
