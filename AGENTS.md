# AGENTS.md — Isekai 开发与维护执行说明

本文件为在本仓库工作的开发者与 AI 编码 Agent 提供统一的目录约定、命令、边界与文档同步要求。日常协作、分支与 PR 规范见 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 1. 当前仓库基线

- **项目形态**：HTML5 单人 3D / 2D 跨次元冒险游戏《试印版人生》（Three.js `0.187.0` + 原生 Canvas 2D、Vite `8.4.4`、TypeScript `7.0.2`、Node.js `>=24.12.0`）。
- **主线入口与联调入口**：
  - `/`（[index.html](index.html) → [src/demos/opening-chapter1/main.ts](src/demos/opening-chapter1/main.ts)）：完整主线（序幕、第一关《四季回廊》、第二关《风的刻度》、第三关《底片终局台》、终章《相纸上的名字》与结算）。[opening.html](opening.html) 保留兼容跳转。
  - `/sandbox.html`（[sandbox.html](sandbox.html) → [src/main.ts](src/main.ts)）：白潮客厅与四季回廊自由联调页。
  - `/level2.html`、`/demos/boss2d-offline.html`、`/demos/ending.html`、`/boss-preview.html`、`/demos/`：各章节独立调试入口与历史演示画廊，完整列表见 [docs/07-演示入口与可复用模块索引.md](docs/07-演示入口与可复用模块索引.md)。
- **音频与旁白现状**：完整主线已接入 118 条条件旁白（第一关 41 + 第二关 44 + 第三关 33）、同步字幕、Web Audio 合成音效与 5 首 CC BY 4.0 配乐（`src/shared/audio/` 与 `public/assets/audio/bgm/`）。静音（`M`）或关闭配乐时字幕必须保持正常显示。标题页提供「章节直达」与全三章 74 条互动旁白的「彩蛋图鉴」（静默写入 `localStorage`、不弹游戏内徽章，支持按需复用已打包原声试听）。

## 2. 常用命令

在仓库根目录执行（要求 Node.js `>=24.12.0`）：

| 命令 | 用途 |
| :--- | :--- |
| `npm ci` | 安装根目录依赖 |
| `npm run dev` | 启动本地开发服 |
| `npm run typecheck` | 严格 `tsc --noEmit`（禁止放宽 `tsconfig.json` 中的严格选项） |
| `npm test` | 运行 `src/**/*.test.ts` 与 `experiments/boss2d-demo/*.test.mjs`（当前共 37 个测试文件、246 项单测） |
| `npm run build` | 执行 Vite 生产构建 |
| `npm run check` | 依次执行 `typecheck`、`test` 与 `build`（与 CI 一致） |
| `npm run demo:opening` | 使用现有第三关与终章页面重建完整离线单页并校验 118 条旁白与 5 首音乐 |
| `npm run story` | 依次重建第三关（`demo:boss`）、终章（`demo:ending`）与完整离线版（`demo:opening`） |
| `npm run demo:level2` | 打包独立第二关离线文件至 `out/level2.html` |

> 修改 `experiments/ending/` 源码后，首次运行 `npm run demo:ending` 或 `npm run story` 前需先执行 `npm install --prefix experiments/ending --package-lock=false`。

## 3. 目录分工与修改边界

修改代码前先确认受影响模块与跨目录复用关系：

- **主线与关卡逻辑**：
  - 序幕与跨章调度：`src/demos/opening-chapter1/**`、`src/shared/chapter-handoff.ts`
  - 第一关 2D 四季回廊：`src/world2d/season-course.ts`、`src/world2d/season-rooms/**`、`src/world2d/season-stage.ts`
  - 第二关《风的刻度》：`src/levels/windclock/**`
  - 第三关《底片终局台》：`experiments/boss2d-demo/**`（`vite.config.ts` 原样提供 `boss2d-offline.html`）
  - 终章《相纸上的名字》：`experiments/ending/**`（输出至 `public/demos/ending.html`）
- **3D 公共舞台与渲染**：`src/world3d/**`（`whitetide-stage.ts`、`ep6-actor.ts`、`sylvia-full.ts`、`sylvia-q.ts`、`print-fx.ts`、`gpu-ao.ts`、`photo-surface.ts`、`print-contact.ts`、`tabletop-anchors.ts`、`archive-collision.ts`）
- **跨维状态与音频**：`src/bridge/**`、`src/shared/state/**`、`src/shared/audio/**`
- **关键复用约束**：
  1. `src/world3d/whitetide-stage.ts` 直接复用 `experiments/modern-room/` 中的房间建筑、光照与碰撞模块；`src/world2d/season-stage.ts` 直接复用 `experiments/season-ac-demo/renderer2d.ts`。改动这些实验目录文件后必须跑通根目录 `npm run check`。
  2. `src/shared/state/` 与 `src/bridge/runtime.ts` 属于共享状态与生命周期契约。增量可选字段可随功能改动；破坏性签名变更须拆出独立重构 PR。
  3. 所有运行时静态资源必须通过 `import.meta.env.BASE_URL` 相对路径加载，禁止写入本机绝对路径、未授权外部素材或网络外链依赖（`scripts/build-opening.mjs` 会对此执行自动检查）。

## 4. 提交前检查清单

1. 从最新 `main` 切出独立分支（`feat/`、`fix/`、`docs/`、`refactor/`），不直接向 `main` 推送。
2. `npm run check` 退出码为 `0`；如改动主线、旁白、配乐、第三关或终章且需要同步离线单页，同步运行 `npm run demo:opening` 或 `npm run story`。
3. 检查 `git status` 与 `git diff --check`，确保未混入 `out/`、`dist/`、`node_modules/`、`archives/` 或临时文件。
4. 涉及浏览器画面、交互手感或性能改动时，如实记录实际验证过的环境与未覆盖项；仅跑过 `npm run check` 时不宣称已完成浏览器验收。
5. 涉及音乐增删或剪辑/变调修改时，同步更新 [public/assets/audio/bgm/配乐表与署名.md](public/assets/audio/bgm/配乐表与署名.md) 与游戏内署名显示。

## 5. 文档同步映射表

改动左侧内容时，在同一 PR 内核对并同步右侧主文档（历史归档目录 `docs/archive/` 一般不随日常迭代修改）：

| 改动范围 | 对应同步检查的文档 |
| :--- | :--- |
| 主线剧情、结局演出或章节文案 | [docs/01-故事线与章节设计.md](docs/01-故事线与章节设计.md) |
| 关卡玩法、跨维机制、操作键位或 `src/shared/state/` | [docs/02-玩法机制与跨维设计.md](docs/02-玩法机制与跨维设计.md) |
| 角色模型、2D 图集、Boss 材质、字幕规范或 5 首配乐 | [docs/03-美术风格、角色与音频说明.md](docs/03-美术风格、角色与音频说明.md)、[public/assets/models/README.md](public/assets/models/README.md)、[public/assets/audio/bgm/配乐表与署名.md](public/assets/audio/bgm/配乐表与署名.md) |
| `package.json`、`vite.config.ts`、构建脚本或目录结构 | [docs/04-技术架构与构建说明.md](docs/04-技术架构与构建说明.md)、[README.md](README.md) |
| 配乐切换规则、打包方式或浏览器验收记录 | [docs/05-配乐、构建与验收记录.md](docs/05-配乐、构建与验收记录.md) |
| 旁白录音、字幕或触发条件（`lines.ts` / `voice/`） | [docs/06-三章旁白与触发条件.md](docs/06-三章旁白与触发条件.md) |
| 网页入口、`public/demos/*`、`src/` 公共模块接口 | [docs/07-演示入口与可复用模块索引.md](docs/07-演示入口与可复用模块索引.md)、[public/demos/index.html](public/demos/index.html) |
| 开发工作流、分支规范或验证要求 | [AGENTS.md](AGENTS.md)、[CONTRIBUTING.md](CONTRIBUTING.md) |
