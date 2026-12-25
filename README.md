<div align="center">

# Isekai · 《试印版人生》

**3D 现实午夜客厅 ⇄ 2D 手绘绘本画片 · HTML5 单人跨次元冒险游戏**

> *她在架上给自己的手办留了一个空位。快门一响，空下来的却是桌前的椅子。*

[![HTML5 CI](https://github.com/azwosile/Isekai/actions/workflows/ci.yml/badge.svg)](https://github.com/azwosile/Isekai/actions/workflows/ci.yml)
![Three.js](https://img.shields.io/badge/Three.js-0.187.0-0b1220?logo=threedotjs&logoColor=ffdf9f)
![Canvas 2D](https://img.shields.io/badge/Canvas_2D-Native-172e4a?labelColor=0b1220)
![TypeScript](https://img.shields.io/badge/TypeScript-7.0.2-3178c6?logo=typescript&logoColor=white)
![Unit Tests](https://img.shields.io/badge/Tests-246_passing-2f9e6f)
![Offline HTML](https://img.shields.io/badge/Single--File_HTML-~95.2_MiB-c89b4b)

[快速开始](#-快速开始) · [实机画面](#-实机画面) · [核心亮点](#-核心亮点) · [章节与操作](#-章节流程与操作) · [技术架构](#-仓库结构与技术栈) · [文档导航](#-文档导航) · [Releases 下载](https://github.com/azwosile/Isekai/releases)

</div>

---

## 简介

凌晨 **02:17**，喜欢做手办的少女希尔薇娅在午夜客厅举起自制的「造物相机」，想给自己打印一个同款纪念手办。快门按下后相机发生故障，本体被吸入桌上的 2D 绘本画片；由于立体深度数据缺失，小型 3D 打印机只能先把她印成一个 **18.1 cm 高的 Q 版试印样品**。

她需要在 3D 现实客厅与 2D 平面画片之间往返解谜、对抗占据打印舱主闸的暗房负片「暗黑希尔薇娅」、夺回缺失的立体层，最终走进房角大型打印舱完成 1:1 正式打印，在电子钟跳向 **02:18** 时回到现实。

```mermaid
flowchart LR
    P["00 序幕 · 02:17 午夜公寓<br/>自拍故障与相纸跨缝"] --> C1["01 第一关 · 四季回廊<br/>8 间 2D 切季单解房"]
    C1 -->|"终台 2D→3D 蓝光试印<br/>化身 18.1 cm Q 版"| C2["02 第二关 · 风的刻度<br/>客厅相片桌 ⇄ 墙面回声钟塔"]
    C2 -->|"带回 II 号轮廓蓝图<br/>投射触发暗黑伏击"| C3["03 第三关 · 底片终局台<br/>镜像战 → 桌边三掌 → 相机对决"]
    C3 -->|"合焦反拍定影 NO.03<br/>收回缺失立体层"| E["04 终章 · 相纸上的名字<br/>1:1 正式打印 → 02:18 回归现实"]
```

---

## 核心亮点

- **3D ⇄ 2D 双向跨维解谜**：在 3D 白潮客厅相片桌与 2D 绘本画片之间往返互动——现实空调遥控器控制画内四季气候与桌面相纸风场；桌外推动马蹄磁铁隔纸吸引画内铁铃，画内接通磁吸反向抬升墙外铁尺与长尾夹；用现实橡皮擦抹去画里的铅笔废稿墙；用金色手表单物件局部回溯碎铃与飘落相纸。
- **一镜到底的跨维视觉演出**：涵盖等身自拍相纸跨缝、5 层蓝光云图 2D→3D 逐层打印、暗黑希尔薇娅破纸而出的桌边三掌、桌面双相机调焦反拍定影 `NO.03`，以及终章 1:1 实体打印舱回归。
- **118 条条件旁白 + 74 条彩蛋图鉴**：单次完整流程约 **5–10 分钟**，收录 **118 条**条件触发语音、同步字幕、合成音效与 **5 首 CC BY 4.0 动态混音配乐**（旁白自动压低配乐、负片对峙实时降四音阶变调）；标题页内置 **「彩蛋图鉴」**，静默收录全三章 **74 条**互动与打破第四面墙吐槽旁白，支持按章节筛选与原声试听。
- **零配置单文件离线可玩 + 章节直达**：全套 3D GLB 模型、2D 图集、118 条语音与 5 首配乐无损打包进单个离线 HTML（`~95.2 MiB`），桌面浏览器直接打开即可断网游玩；标题页内置 **「章节直达」**，可一键进入序幕自拍、第一关、蓝光试印、第二关、第三关（含直达三掌 / 相机对决）或终章。

---

## 实机画面

| 3D 午夜客厅与 18.1 cm Q 版相片桌 | 2D 四季回廊 · 冬景 |
| :---: | :---: |
| ![3D 白潮午夜客厅与 18.1 cm Q 版相片桌画面](docs/figures/showcase/main-whitetide-q-tabletop.jpg) | ![2D 四季回廊冬景实机画面](docs/figures/showcase/main-world2d-winter.jpg) |
| **2D → 3D 蓝光云图逐层试印** | **第三关 · 暗黑希尔薇娅桌边三掌** |
| ![2D 至 3D 蓝光云图逐层打印回桌画面](docs/figures/showcase/main-print-fx-return.jpg) | ![第三关暗黑希尔薇娅破纸而出桌边三掌画面](experiments/boss2d-demo/docs/boss.png) |
| **第三关 · 桌面相机反拍定影 NO.03** | **同客厅 1.72 m 等身希尔薇娅漫游** |
| ![第三关桌面双相机反拍定影 NO.03 成片画面](experiments/boss2d-demo/docs/duel-end.png) | ![同客厅等身希尔薇娅漫游画面](docs/figures/showcase/main-ep6-living-roam.jpg) |

---

## 快速开始

### 方式一：直接游玩离线单文件（推荐）

下载 [public/demos/opening-chapter1.html](public/demos/opening-chapter1.html)（约 `95.22 MiB`，内嵌全部素材、118 条语音与 5 首配乐；也可前往 [Releases](https://github.com/azwosile/Isekai/releases) 获取发布包），用支持 WebGL 2 的桌面版 **Chrome** 或 **Edge** 直接打开，无需联网或安装环境。

- **开始游戏**：点击「开始游戏」或按 `Enter` / `Space` 从 02:17 序幕完整体验。
- **章节直达**：点击标题页「章节直达」可一键跳转至序幕自拍跨缝、第一关、2D→3D 蓝光试印、第二关、第三关（镜像战 / 桌边三掌 / 相机对决）或终章。
- **彩蛋图鉴**：点击标题页「彩蛋图鉴」查看全三章 74 条隐藏互动旁白的收集进度与触发线索（默认静默收录、不弹打扰徽章；开启「显示未解锁」可直接预览台词并试听原声）。
- **设置**：调整背景音乐音量、画面质量、声音开关与帧率显示，并查看操作说明与 CC BY 4.0 音乐署名；将音乐音量调为 `0%` 可单独保留旁白与音效。

> **Windows 独显启动（可选）**：双击根目录的 [play-gpu.cmd](play-gpu.cmd)，按 `1` 启动完整主线，按 `2` 启动独立第二关（需先运行 `npm run demo:level2`），按 `3` 启动独立第三关。该脚本使用独立本地 Chrome 配置目录 `%LOCALAPPDATA%\Isekai\ChromeGPU` 请求高性能显卡。

### 方式二：本地开发服务器运行

需要 **Node.js 24.12** 或更高版本：

```sh
npm ci
npm run dev
```

启动后在浏览器访问：

| 本地地址 | 页面说明 |
| :--- | :--- |
| `http://localhost:5173/` | **完整主线**（序幕至终章 + 章节直达 + 彩蛋图鉴） |
| `http://localhost:5173/sandbox.html` | 白潮客厅与四季回廊自由联调页 |
| `http://localhost:5173/level2.html` | 第二关「风的刻度」独立试玩 |
| `http://localhost:5173/demos/boss2d-offline.html` | 第三关「底片终局台」独立试玩 |
| `http://localhost:5173/demos/ending.html` | 终章「相纸上的名字」独立演出 |
| `http://localhost:5173/boss-preview.html` | 暗黑希尔薇娅材质与 2D 图集预览 |
| `http://localhost:5173/demos/` | 离线演示画廊（含各阶段历史演示） |

---

## 章节流程与操作

| 章节 | 核心体验 |
| :--- | :--- |
| **序幕 · 午夜公寓（02:17）** | 从卧室走到客厅相片桌前按 `E` 自拍，故障显影后向右跨过相纸金色白边进入画中 |
| **第一关 · 四季回廊** | 8 间单屏单解房；无二段跳，依靠单跳、1 次可刷新空冲、挥杖击铃与切换四季抵达终台，按 `E` 蓝光试印为 18.1 cm Q 版回到客厅 |
| **第二关 · 风的刻度** | 在客厅相片桌与墙面《回声钟塔》往返；利用四季风场、双向马蹄磁铁、橡皮擦与手表局部回溯取回 II 号轮廓蓝图，回桌按 `E` 投射并触发伏击 |
| **第三关 · 底片终局台** | 与暗黑希尔薇娅进行 2D 镜像战（第 8 击狂暴、第 16 击破镜），连续闪避桌边三掌，随后在桌面相机对决中躲开快门并完成两轮调焦反拍，定影生成 `NO.03` |
| **终章 · 相纸上的名字** | 造物相机从本局 `NO.03` 读回立体层；前往房角大型打印舱按 `E` 完成 1:1 正式打印，电子钟跳至 `02:18` 并进入结算 |

<details>
<summary><b>展开查看完整操作键位表</b></summary>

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

</details>

---

## 仓库结构与技术栈

- **渲染与工程**：Three.js `0.187.0` + 原生 Canvas 2D 双画布架构、Vite `8.4.4`、TypeScript `7.0.2`（严格模式）、Node.js `>=24.12.0`。
- **质量保障**：内置 **246 项**自动化单元测试（覆盖跨维状态机、8 间单解房标准解、118 条条件旁白触发器、74 条彩蛋图鉴数据与音频提取、Boss 战与相机对决仿真、3D 打印与贴地契约），与 GitHub Actions CI 保持一致。

<details>
<summary><b>展开查看构建检查命令与目录结构</b></summary>

### 常用命令

| 命令 | 说明 |
| :--- | :--- |
| `npm run check` | 依次执行严格类型检查（`tsc --noEmit`）、单元测试（246 项）与 Vite 生产构建，与 GitHub Actions CI 一致 |
| `npm test` | 运行 `src/**/*.test.ts` 与 `experiments/boss2d-demo/*.test.mjs` |
| `npm run preview` | 本地预览 `dist/` 生产构建 |
| `npm run demo:opening` | 使用现有第三关与终章页面打包完整离线版至 `out/试印版人生-最终版.html` 与 `public/demos/opening-chapter1.html`，同时校验 118 条旁白与 5 首配乐 |
| `npm run story` | 依次重建第三关、终章与完整离线版（首次修改终章源码前需先执行 `npm install --prefix experiments/ending --package-lock=false`） |
| `npm run demo:level2` | 单独打包第二关离线文件 `out/level2.html` |

### 目录概览

```text
.
├── index.html                  # 完整主线入口（含标题页章节直达与彩蛋图鉴；opening.html 兼容跳转至此）
├── sandbox.html                # 白潮客厅自由联调页（src/main.ts）
├── level2.html / boss-preview.html / selfie-demo.html / passage-ep6.html / prism-combat.html
├── play-gpu.cmd                # Windows Chrome 独显启动脚本
├── src/
│   ├── demos/                  # 主线开场控制器（opening-chapter1/）、图鉴音频复用、跨缝、自拍样片、Boss 预览
│   ├── levels/                 # 第二关（windclock/）与折光花灵战斗（prism-combat/）
│   ├── world2d/                # 2D 四季回廊（season-course / season-rooms / season-stage）等
│   ├── world3d/                # 3D 白潮客厅舞台、角色加载与动画、蓝光打印、GPU AO 与相纸表面
│   ├── bridge/                 # 双画布调度与状态桥接
│   └── shared/                 # 共享状态机、跨章交接、旁白队列、74 条彩蛋图鉴、配乐播放器与合成音效
├── experiments/                # 3D 公寓、四季渲染器、蓝光打印、第三关 v8、终章独立源码
├── public/
│   ├── assets/                 # GLB 角色模型、客厅网格色板、2D 图集、敌人贴图、5 首 BGM
│   └── demos/                  # 离线完整版（opening-chapter1.html）、终章、演示画廊与历史单页
├── scripts/                    # 离线打包脚本与素材生成脚本
└── docs/                       # 主文档、技术参考与历史归档
```

</details>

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
