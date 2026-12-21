# Isekai · 《试印版人生》

基于 **Three.js** 与原生 **Canvas 2D** 的 HTML5 单人 3D / 2D 跨次元冒险游戏，运行在支持 WebGL 2 的桌面浏览器中。

[完整故事线](docs/01-故事线与章节设计.md) · [玩法与跨维设计](docs/02-玩法机制与跨维设计.md) · [文档目录](docs/README.md) · [Releases 下载](https://github.com/azwosile/Isekai/releases) · [Discussions](https://github.com/azwosile/Isekai/discussions)

---

## 简介

凌晨 02:17，喜欢做手办的少女希尔薇娅在午夜客厅举起自制的「造物相机」，打算给自己打印一个同款纪念手办。快门按下后相机发生故障，本体被吸入桌上的 2D 绘本画片。由于模型数据不完整，小型 3D 打印机只能先把她印成一个 18.1 cm 高的 Q 版试印样品。她需要在 3D 现实客厅与 2D 平面画片之间往返解谜、对抗占据主闸的暗房负片、找回缺失的立体数据，最终完成 1:1 正式打印回到现实。

当前 `main` 分支包含完整的序幕、三个关卡与终章结局，单次通关约 **5–10 分钟**，收录 **118 条条件旁白**、同步字幕、操作音效与 **5 首背景音乐**（CC BY 4.0）。

| 3D 午夜客厅与 Q 版相片桌 | 2D 四季回廊（冬景） |
| :---: | :---: |
| ![3D 白潮午夜客厅与 18.1 cm Q 版相片桌画面](docs/figures/showcase/main-whitetide-q-tabletop.jpg) | ![2D 四季回廊冬景实机画面](docs/figures/showcase/main-world2d-winter.jpg) |
| **2D → 3D 蓝光打印过渡** | **同客厅 1.72 m 等身漫游** |
| ![2D 至 3D 蓝光云图逐层打印回桌画面](docs/figures/showcase/main-print-fx-return.jpg) | ![同客厅等身希尔薇娅漫游画面](docs/figures/showcase/main-ep6-living-roam.jpg) |

---

## 快速开始

### 方式一：直接游玩离线单文件

下载 [public/demos/opening-chapter1.html](public/demos/opening-chapter1.html)（约 `99.92 MB`，已内嵌全部素材与音频，或前往 [Releases](https://github.com/azwosile/Isekai/releases) 下载发布包），使用支持 WebGL 2 的桌面版 Chrome 或 Edge 直接打开，无需联网或安装环境。

- 点击「开始游戏」或按 `Enter` / `Space` 从序幕开始。
- 点击「设置」可调整背景音乐音量、画质、游戏声音与帧率显示，并查看操作说明与音乐署名；将音乐音量调为 `0%` 可单独保留旁白与音效。
- 进度仅保存在当前页面会话中，刷新或返回标题会重置。

> **Windows 独显启动（可选）**：双击根目录的 [play-gpu.cmd](play-gpu.cmd)，按 `1` 启动完整主线，按 `2` 启动独立第二关（需先运行 `npm run demo:level2`），按 `3` 启动独立第三关。该脚本使用独立本地 Chrome 配置目录 `%LOCALAPPDATA%\Isekai\ChromeGPU` 请求高性能显卡，实际使用的显卡仍取决于系统与浏览器设置。

### 方式二：本地开发服务器运行

需要 **Node.js 24.12** 或更高版本：

```sh
npm ci
npm run dev
```

启动后在浏览器访问：

- `http://localhost:5173/` — 完整主线（序幕至终章）
- `http://localhost:5173/sandbox.html` — 白潮客厅与四季回廊自由联调页
- `http://localhost:5173/level2.html` — 第二关「风的刻度」独立试玩
- `http://localhost:5173/demos/boss2d-offline.html` — 第三关「底片终局台」独立试玩
- `http://localhost:5173/demos/ending.html` — 终章「相纸上的名字」独立演出
- `http://localhost:5173/boss-preview.html` — 暗黑希尔薇娅材质与 2D 图集预览
- `http://localhost:5173/demos/` — 离线演示画廊（含各阶段历史演示）

---

## 章节流程与基础操作

### 章节一览

| 阶段 | 主要内容 |
| :--- | :--- |
| **序幕 · 午夜公寓（02:17）** | 从卧室走到客厅相片桌前按 `E` 自拍，演出结束后向右走过相纸白边进入画中 |
| **第一关 · 四季回廊** | 8 间单屏单解房；无二段跳，依靠单跳、1 次可刷新空冲、挥杖击铃与切换四季抵达终台，按 `E` 首次试印为 18.1 cm Q 版回到客厅 |
| **第二关 · 风的刻度** | 在客厅相片桌与墙面《回声钟塔》之间往返；利用四季风场、双向马蹄磁铁、橡皮擦与手表局部回溯取回 II 号轮廓蓝图，回桌按 `E` 投射并触发伏击 |
| **第三关 · 底片终局台** | 与暗黑希尔薇娅进行 2D 镜像战（第 8 击狂暴、第 16 击结束纸内战），连续闪避桌边三掌，随后在桌面相机对决中躲开快门并完成两轮调焦反拍，定影生成 `NO.03` |
| **终章 · 相纸上的名字** | 造物相机从本局 `NO.03` 读回立体层；前往房角大型打印舱按 `E` 完成 1:1 正式打印，电子钟跳至 `02:18` 并进入结算（提供本地 1–5 星评分与音乐署名） |

### 常用键位

| 按键 | 功能 |
| :--- | :--- |
| `W A S D` / 方向键 | 移动（2D 关卡使用 `A / D` 或 `← / →`） |
| `Space`（2D 兼 `W` / `↑`） | 跳跃；相机对决中用于调焦与快门 |
| `Shift`（第三关兼 `X`） | 2D 空中/地面冲刺；3D 加速；三掌闪避 |
| `J` / 鼠标左键 | 挥杖击铃、下劈借力（`↓ + J`）与攻击 |
| `1` `2` `3` `4` / `R` | 切换春、夏、秋、冬四季（`R` 循环） |
| `E` | 自拍、打印、入画、桌面道具互动、投射蓝图、确认正式打印 |
| `K` / 鼠标右键 | 第二关单物件时间回溯；第三关怀表缓时 |
| `Tab` | 第一关切换手感；第二关橡皮模式下切换目标废稿 |
| `M` / `P` / `?` / `H` / `N` / `Esc` | 开关声音（保留字幕）/ 帧率面板 / 操作说明 / 第二关帮助 / 第二关分级提示 / 暂停与返回 |

---

## 构建与检查命令

| 命令 | 说明 |
| :--- | :--- |
| `npm run check` | 依次执行严格类型检查（`tsc --noEmit`）、单元测试（243 项）与 Vite 生产构建，与 GitHub Actions CI 一致 |
| `npm test` | 运行 `src/**/*.test.ts` 与 `experiments/boss2d-demo/*.test.mjs` |
| `npm run preview` | 本地预览 `dist/` 生产构建 |
| `npm run demo:opening` | 使用仓库现有第三关与终章页面打包完整离线版至 `out/试印版人生-最终版.html` 与 `public/demos/opening-chapter1.html`，同时校验 118 条旁白与 5 首配乐 |
| `npm run story` | 依次重建第三关、终章与完整离线版（首次修改终章源码前需先执行 `npm install --prefix experiments/ending --package-lock=false`） |
| `npm run demo:level2` | 单独打包第二关离线文件 `out/level2.html` |

---

## 仓库结构概览

```text
.
├── index.html                  # 完整主线入口（opening.html 兼容跳转至此）
├── sandbox.html                # 白潮客厅自由联调页（src/main.ts）
├── level2.html / boss-preview.html / selfie-demo.html / passage-ep6.html / prism-combat.html
├── play-gpu.cmd                # Windows Chrome 独显启动脚本
├── src/
│   ├── demos/                  # 主线开场控制器（opening-chapter1/）、跨缝、自拍样片、Boss 预览
│   ├── levels/                 # 第二关（windclock/）与折光花灵战斗（prism-combat/）
│   ├── world2d/                # 2D 四季回廊（season-course / season-rooms / season-stage）等
│   ├── world3d/                # 3D 白潮客厅舞台、角色加载与动画、蓝光打印、GPU AO 与相纸表面
│   ├── bridge/                 # 双画布调度与状态桥接
│   └── shared/                 # 共享状态机、跨章交接、旁白队列、配乐播放器与合成音效
├── experiments/                # 3D 公寓、四季渲染器、蓝光打印、第三关 v8、终章独立源码
├── public/
│   ├── assets/                 # GLB 角色模型、客厅网格色板、2D 图集、敌人贴图、5 首 BGM
│   └── demos/                  # 离线完整版（opening-chapter1.html）、终章、演示画廊与历史单页
├── scripts/                    # 离线打包脚本与素材生成脚本
└── docs/                       # 主文档、技术参考与历史归档
```

---

## 文档导航

完整索引见 [docs/README.md](docs/README.md)。常用文档如下：

- [01 · 故事线与章节设计](docs/01-故事线与章节设计.md) — 剧情梗概、人物规则与各章流程
- [02 · 玩法机制与跨维设计](docs/02-玩法机制与跨维设计.md) — 实机关卡规则、跨维机制与键位
- [03 · 美术风格、角色与音频说明](docs/03-美术风格、角色与音频说明.md) — 希尔薇娅三形态资产规格、暗黑 Boss 预览与音频说明
- [04 · 技术架构与构建说明](docs/04-技术架构与构建说明.md) — 架构、模块依赖、构建与测试说明
- [05 · 配乐、构建与验收记录](docs/05-配乐、构建与验收记录.md) — 八段配乐、打包校验与浏览器实测记录
- [06 · 三章旁白与触发条件](docs/06-三章旁白与触发条件.md) — 118 条条件旁白与台词原文
- [07 · 演示入口与可复用模块索引](docs/07-演示入口与可复用模块索引.md) — 全部网页/离线入口与代码模块速查
- [AGENTS.md](AGENTS.md) / [CONTRIBUTING.md](CONTRIBUTING.md) — 开发维护约定与协作说明

---

## 音乐署名与版权说明

- **背景音乐（CC BY 4.0）**：游戏使用的 5 首背景音乐来自 **Scott Buckley**（`Sleep`、`Omega`）与 **PeriTune / むつき醒 (Sei Mutsuki)**（`Breeze`、`Petite Walk`、`Gentle_Theme2 (MusicBox)`），均按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 许可使用（其中第二关至第三关过场对《Sleep》做了降调处理）。完整来源与署名见 [public/assets/audio/bgm/配乐表与署名.md](public/assets/audio/bgm/配乐表与署名.md)。
- **代码与原创内容**：上述 CC BY 4.0 许可仅涵盖所列五首音乐，不涵盖本仓库的源码、原创 3D/2D 美术与旁白录音；仓库目前未添加开源代码许可证，相关内容默认保留所有权利。

## 反馈与交流

- 遇到画面、声音或通关流程问题，请在 [GitHub Issues](https://github.com/azwosile/Isekai/issues) 提交问题反馈，建议附带系统、浏览器、显卡以及运行方式（离线 HTML 还是本地开发服）。
- 试玩体验、想法交流与版本说明请查看 [GitHub Discussions](https://github.com/azwosile/Isekai/discussions)。
