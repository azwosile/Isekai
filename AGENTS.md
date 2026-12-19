# AGENTS.md — Isekai 多 Agent 并行开发执行契约

本仓库为 **Isekai**（HTML5 二次元 3D ↔ 2D 跨次元冒险游戏），由 **5 人小队在 70 小时内** 驱动多款 AI 编码 Agent 并行开发。本文件为所有 Agent 的唯一执行契约；人类治理、看板流转与合并规则见 [`CONTRIBUTING.md`](CONTRIBUTING.md)。

## 0. 当前阶段（M1 双世界竖切实机推进中 · 一体化主工程已落地）

- 已选定 **Three.js + Canvas 2D 双画布**，引擎对比和接入方式见 [技术架构](docs/05-HTML5技术架构与多引擎评估.md)。
- **主工程一体化跨维入口（`src/main.ts` 已升级）**：[`src/main.ts`](src/main.ts) 与 [`index.html`](index.html) 已由早期 M0 双画布占位壳升级为**方案 A 一体化跨维主工程**——源码级直拼白潮午夜客厅（`experiments/modern-room/`）、18.1 cm Q 版 56 骨 9 动作桌面自拍入画（待机/起步/走路/`Shift` 跑步/急停/左右转/跳跃/交互）、同客厅 `T` 键无缝切 EP6 1.72 m 等身全屋真实步行（`1.27 m/s`）/ `Shift` 小跑（`2.85 m/s`）漫游、手绘 WebP 2D 8 间单解四季回廊（进入 2D 自动暂停 3D GPU 渲染）、5 层蓝光云图逐层打印回桌，以及 WebGL2 硬件显卡检测、三档双边接触 AO / 分部位 `aoMask` 与实时 GPU 监控面板（`P`）。正式开场与重制版第一关连贯入口见 [`opening.html`](opening.html) / [`public/demos/opening-chapter1.html`](public/demos/opening-chapter1.html)。
- **实机演示与阶段成果总入口**：从 [09 · 实机演示与阶段成果总览](docs/09-实机演示与阶段成果总览.md) 进入。仓库保留 **12 份零外链离线单页演示**（[`public/demos/`](public/demos/index.html)，开发服访问 `/demos/`）：四季回廊 v2（`season-ac-demo.html`）、相纸升维·蓝光云图 2D→3D 打印过渡（`print-transition-demo.html`）、2D《金叶回廊》（`ginkgo-atrium.html`）、3D 午夜公寓与客厅巨型相片桌（`modern-room-explore.html`）、Q 版希尔薇娅 18.1 cm 绑骨试装（`sylvia-q-preview.html`）、Q 版希尔薇娅 56 骨 9 动作库（`sylvia-q-motion.html`），以及 EP6 等身希尔薇娅六份离线演示（`sylvia-full-studio.html`、`sylvia-full-room.html`〔早期卧室快照，不含客厅〕、`sylvia-full-whitetide.html`〔白潮光影参考〕、`sylvia-full-living-roam.html`〔全屋扩建客厅与巨桌自由漫游〕、`sylvia-full-motion.html`〔步行/小跑步态交互检查台〕、`sylvia-full-field.html`〔白潮回廊 8s 自动试走 + `Shift` 小跑〕）。
- **核心模块映射与单元测试（共 `53` 项单测，`npm run check` 全绿，开发 M1/M2 功能时直接复用，避免重复造轮子）**：

| 模块路径 | 职责与复用边界 | 单测数 |
| :--- | :--- | :---: |
| [`src/main.ts`](src/main.ts) + [`src/ui/app.css`](src/ui/app.css) | 一体化主工程运行入口、单 RAF 循环（进 2D 暂停 3D GPU）、玻璃拟态 HUD、GPU 监控、拍立得取景框与 `window.__isekaiApp` 调试 API（L2 热点） | — |
| [`src/shared/state/`](src/shared/state/index.ts) | 跨次元共享状态机 `DimensionStore` 与类型化事件总线（L2 共享契约） | 8 |
| [`src/bridge/runtime.ts`](src/bridge/runtime.ts) | 双画布维度生命周期调度与懒加载挂载器（严格先 `exit` 后 `enter`） | 3 |
| [`src/bridge/integration.ts`](src/bridge/integration.ts) | 主工程进度映射、蓝光打印双档时长（`2.2 s / 1.1 s`）、EP6 形态/档位持久化与异常回滚 | 4 |
| [`src/shared/audio/sound-kit.ts`](src/shared/audio/sound-kit.ts) | 四季回廊与蓝光打印 Web Audio 合成音效套件（无外置音频依赖） | — |
| [`src/world3d/whitetide-stage.ts`](src/world3d/whitetide-stage.ts) | 白潮客厅 3D 主舞台：64 相片巨桌、Q 版自拍入画、`print-fx` 回桌与 `T` 切 EP6 等身（含全量 `disposeObjectTree`、静态/动态双层阴影、桌面贴地高度） | — |
| [`src/world3d/ep6-actor.ts`](src/world3d/ep6-actor.ts) | EP6 1.72 m 动作混合控制器：`Rest`/`Walk_Test`/`Run_Test` 同步相位三轨（`1.27 / 2.85 m/s` 步距锁相零滑步）、15 骨无损 `Wave` 叠合、转向/启停弹簧物理、腾空衰减贴地、7 组表情与 `G` 懒切 `69k ↔ 135k` | — |
| [`src/world3d/gpu-ao.ts`](src/world3d/gpu-ao.ts) | `WEBGL_debug_renderer_info` 硬件检测、自适应稳帧、三档双边接触 AO 管线与透明层 `PRESERVE_AO_*` Alpha 保护预设 | 4 |
| [`src/world3d/print-fx.ts`](src/world3d/print-fx.ts) | 仅依赖 `three` 的 5 层蓝光云图 2D→3D 打印特效与 Q 版分部位 `aoMask` 常态/打印材质（复用至迷你与房角超大打印机） | 5 |
| [`src/world3d/sylvia-q.ts`](src/world3d/sylvia-q.ts) | Q 版 56 骨 9 动作规格、弹簧骨动画掩码与平滑 crossfade 桌面运动状态机（待机/起步/走路/跑步/急停/左右转/跳跃/交互） | 4 |
| [`src/world3d/sylvia-full.ts`](src/world3d/sylvia-full.ts) | EP6 等身双档动作 GLB（Meshopt）+ 白潮显示 sRGB NPR（含分部位 `aoMask` 与 `uAoEnabled` 门控）加载器 | 7 |
| [`src/world3d/tabletop-anchors.ts`](src/world3d/tabletop-anchors.ts) | 客厅巨型相片桌 `4.4 × 2.05 m` 阶段 B 坐标与道具锚点契约 | 5 |
| [`src/world2d/season-stage.ts`](src/world2d/season-stage.ts) | 手绘 WebP 2D 四季回廊主工程适配器，并实时绘制 3D 巨桌相片纹理 | — |
| [`src/world2d/season-course.ts`](src/world2d/season-course.ts) | 2D 6 章 8 间单屏单解四季《汐》确定性仿真（严格无二段跳 + 1 次可充能空冲 + 有序门禁圆形传送门，含 `season-room-blueprint.ts` / `season-rooms/*` 与自定义自由卷轴兼容守卫 `getActiveRoom`） | 41 |
| [`src/world2d/ginkgo-course.ts`](src/world2d/ginkgo-course.ts) | 早期《金叶回廊》风铃连跳、留影守卫与怀表时停确定性仿真 | 5 |
| [`src/world2d/preview.ts`](src/world2d/preview.ts) | 2D 首屏横版适配器基线（PR #38，配套 [`examples/amber-forest.html`](examples/amber-forest.html)） | 2 |

- **自包含运行时静态资产（全部经 `import.meta.env.BASE_URL` 相对路径加载，禁止硬编码绝对或仓外路径）**：
  - **白潮客厅网格与色板**：[`public/assets/room/surfaces.bin.gz`](public/assets/room/surfaces.bin.gz)（gzip level 9，`1.50 MB` / `1,504,215 B`，解压后 `8,048,736 B`；运行时自动识别 `0x1f 0x8b` 魔数并在需要时经 `DecompressionStream('gzip')` 解压，同时兼容 `vite preview` 自动 `Content-Encoding: gzip` 与 GitHub Pages 原始 `.gz`）、`surfaces.json`（`32.9 KB`）、`palettes.json`（`7.3 KB`）。
  - **手绘 2D 四季回廊图集**：[`public/assets/world2d/assets2d.json`](public/assets/world2d/assets2d.json)（`2.00 MB` / `2,001,720 B`，按需 `fetch`，初始化时一次性完成绿幕扣底与四季石台烘焙缓存）。
  - **角色 Web GLB 模型**：Q 版 [`public/assets/models/sylvia-q-ep4-web.glb`](public/assets/models/sylvia-q-ep4-web.glb)（`4.29 MB`、`103,529` tris、56 骨骼 / 18 弹簧骨、9 条多帧动作、WebP 免解码器、18.1 cm 桌面比例）；等身 EP6 双档 [`sylvia-full-high.glb`](public/assets/models/sylvia-full-high.glb)（`4.84 MB` / `134,648` tris，`legMask` 去袜内遮挡面）与 [`sylvia-full-low.glb`](public/assets/models/sylvia-full-low.glb)（`2.45 MB` / `68,872` tris，Meshopt 压缩，76 骨骼、13 形态键、内置 3 条 Clip：`Wave` `2.5 s` / `Walk_Test` `1.0 s` / `Run_Test` `0.67 s`），规格与接入见 [`public/assets/models/README.md`](public/assets/models/README.md)。
  - **实验源码目录**：[`experiments/modern-room/`](experiments/modern-room/README.md)（主工程 3D 舞台直接复用其建筑/光影/碰撞源码）、[`experiments/season-ac-demo/`](experiments/season-ac-demo/README.md)（主工程 2D 舞台直接复用其 `SeasonRenderer2D`）、[`experiments/print-transition-demo/`](experiments/print-transition-demo/README.md)。
- **已锁定故事主题（《试印版人生》）**：爱做手办的少女**希尔薇娅（cos 魔法少女）**发明了能将照片人物直接打印到现实的「造物相机」，试着给自己打一个同款手办时相机故障将她本人作为素材吸入相纸，卷入桌上绘本参考相片（2D 异世界）；因模型数据不全，小型 3D 打印机只能先打出 **15–20 cm Q 版试印样品**回桌面（客厅巨型相片桌）借助现实物件修整素材，需回相片找回缺失立体信息与完整 1:1 模型蓝图，终局在房角超大 3D 打印机完成 1:1 正式打印并弹出提示**「打印完成，请为本次服务评分。」**（详见 [Discussion #5](https://github.com/azwosile/Isekai/discussions/5) 与 [GDD](docs/01-游戏总策划案-GDD.md)）。
- **已锁定玩法与视角规则**：全作保留 **2 个核心世界**（3D 现实房间 `reality_3d` + 2D 绘本素材画片 `world_2d`，砍独立 3D 异世界）；3D 侧采用**两阶段合一**（开场第一人称探索午夜公寓及客厅巨型相片桌 → 小型 3D 打印机打出 15–20 cm Q 版试印样品后切为第三人称桌面纯解谜，3D 无战斗 → 终局房角超大 3D 打印机 1:1 正式打印返乡）；2D 侧采用**两者融合**（《汐》式空中砍风铃接力跳台 + **1 种轻量机制守卫**），且移动规则锁定为**严格无二段跳（精准单跳 + 1 次可充能空中冲刺 + 挥斩/下劈借力）**。入画沿用**「拍什么，什么就进画片」拍立得自拍入画**规则，2D→3D 打印切维统一采用**蓝光云图逐层打印过渡**（`src/world3d/print-fx.ts`，零硬切）。详见 [GDD](docs/01-游戏总策划案-GDD.md)、[02 · 跨次元交互](docs/02-跨次元交互系统设计.md) 与 [03 · 双世界设计](docs/03-双世界探索与战斗解密设计.md)。
- **早期渲染参考与跨缝实现**：白潮绘本光照与四套材质色板见 [08 · 白潮回廊渲染手册](docs/08-白潮回廊-3D异世界场景渲染.md) 与 [色板 JSON](docs/figures/white-tide/palettes.json)；拍立得与开场侧边半身跨缝见 [06 · 相纸之间](docs/06-相纸之间-拍立得跨维方案.md) 与 [07 · 渲染接手手册](docs/07-AI接手手册-相纸之间渲染实现.md)。
- 引擎与画面原型沿用 `spike/<issue>-<slug>` 分支。剩余未定项（2D 正式素材场景主题与地名 [#31](https://github.com/azwosile/Isekai/discussions/31)、`#36` / `#47` 1–2 件 MVP 跨维日用品/纸面谜题、`#6` `AudioHook` 最终事件名）标注 `TBD` 并关联 [Discussions](https://github.com/azwosile/Isekai/discussions)。

## 1. 命令速查

使用 Node.js 24.12+，在仓库根目录运行 `npm run check` 可复现 PR 检查。

| 用途 | 命令 | 说明 |
| :--- | :--- | :--- |
| 安装依赖 | `npm ci` | 按锁文件安装 |
| 本地开发 | `npm run dev` | 启动本地开发服务器（`/` 为一体化主工程，`/demos/` 为 12 份离线演示中心） |
| 类型检查 | `npm run typecheck` | 严格 `tsc --noEmit`，须零错误且禁止放宽 `tsconfig.json` |
| 构建验证 | `npm run build` | 验证 Vite 生产打包与 `public/assets/` 相对路径引用无误 |
| 无头回归测试 | `npm test` | 验证状态机、主工程桥接集成、GPU AO、2D 物理（含 `season-course.test.ts` 41 项）与 3D 锚点/模型回归 |

## 2. 端到端标准工作流

```text
(Discussions) -> Issue -> Projects -> 独立分支 -> PR -> 同步受影响 docs/ -> 合并回 main
```

1. **需求来源**：开放性脑洞、引擎对比、参考游戏与未定机制先在 Discussions 讨论；进入执行前收敛为 Issue，写明目标、所属维度、`Lock Path`、`Blocked By` 与验收标准。
2. **认领与防重** · 在[开发流转看板](https://github.com/users/azwosile/projects/2/views/3)认领 `Ready` 列或人类明确指派的 Issue。
   - 用 `gh issue view <编号> --json blockedBy,assignees` 核对认领人，确认 `Blocked By` 所列前置 Issue 均已 `CLOSED`。
   - 对照 `In Progress` 任务的 `Lock Path` 与开放 PR 的改动文件，确认共享契约和热点文件的修改范围。
   - 将自己（或对应成员）设为 Issue **Assignee**，看板转入 `In Progress`。
3. **分支命名规范**（必须从最新 `main` 切出，禁止直推 `main`）：
   - `feat/<issue>-<slug>`：功能开发（3D / 2D / 跨次元 / 美术 UI）
   - `fix/<issue>-<slug>`：缺陷修复
   - `docs/<issue>-<slug>`：策划、架构或规范文档更新
   - `refactor/<issue>-<slug>`：契约调整与目录重构
   - `spike/<issue>-<slug>`：引擎 PoC、渲染实验与玩法原型（不直接合入 `main`）
4. **文档同步（增 / 改 / 删）**：同一 PR 内对照第 5 节映射表同步更新受影响的 `docs/` 文档；若不影响文档，在 PR 说明中明确勾选“无文档影响”。
5. **提 PR 与看板流转** · 使用 `gh pr create` 提交 PR，正文包含 `Closes #<编号>`（`spike/` 分支除外）。提请审阅时转入 `PR Review`，合入 `main` 并关闭 Issue 后转入 `Done`。

## 3. Lock Path 独占协议与跨次元契约边界

### 3.1 Lock Path 独占防冲突协议

5 人并行开发时，**每个开发类 Issue 必须声明 `Lock Path`**（允许修改的目录或文件范围），Agent 默认**只能编辑 `Lock Path` 内的文件**。

推荐并行隔离边界（按任务划分）：
- 3D 世界模块：`src/world3d/**`（含 `whitetide-stage.ts`、`ep6-actor.ts`、`sylvia-q.ts`、`gpu-ao.ts`、`print-fx.ts`、`sylvia-full.ts`、`tabletop-anchors.ts`）
- 2D 世界模块：`src/world2d/**`（含 `season-stage.ts`、`season-course.ts`、`season-room-blueprint.ts`、`season-rooms/**`、`ginkgo-course.ts`、`preview.ts`）
- 跨次元桥接与共享状态：`src/bridge/**`（含 `runtime.ts`、`integration.ts`）、`src/shared/**`（含 `state/`、`audio/sound-kit.ts`）
- 二次元美术资源与 UI：`src/ui/**`（含 `app.css`）、`public/assets/**`（含 `models/`、`room/`、`world2d/`）
- 关卡与数据配置：`src/levels/**`、`src/data/**`
- 实验源码依赖说明：当前主工程 `src/world3d/whitetide-stage.ts` 与 `src/world2d/season-stage.ts` 直接复用 `experiments/modern-room/` 与 `experiments/season-ac-demo/renderer2d.ts` 的纯源码模块；修改上述被主工程引用的实验文件须同时保持原独立打包脚本兼容并通过 `npm run check`。

### 3.2 跨次元共享状态契约变更规范

以下文件属于**跨次元共享契约与单体热点文件**（建议同一时间仅单分支修改）：
- 共享契约：`src/shared/state/`、`src/bridge/integration.ts`、`src/shared/audioHook.ts`（预留）
- 应用入口与配置：`src/main.ts`、`index.html`、`package.json`、`vite.config.ts`、`tsconfig.json`

变更分层规则：
- **增量兼容变更（Additive）**：新增可选字段（`prop?: T`）、新增跨次元事件类型、新增 `AudioHook` 事件名，可随功能分支推进并在 PR 中列明新增项。
- **破坏性契约变更（Breaking）**：重命名/删除共享状态字段、修改跨次元事件 payload 结构或切换维度生命周期签名时，**必须拆分为独立小体积 `refactor/` Contract PR 优先合入 `main`**，禁止夹带业务代码。

### 3.3 越界停止与例外协议（Stop & Escalate）

- 若实现过程中发现必须修改 `Lock Path` 之外的文件：
  - 涉及**破坏性契约改动**：立即停止编写业务代码，拆出独立 Contract PR 或在原 Issue 留言说明所需接口后结束本轮。
  - 涉及**最小增量兼容改动**或**紧急止血修复**：在 PR 正文填写 `## Lock Path 越界说明`，逐文件说明路径与理由，并交由人工审阅合并。

## 4. 完成定义（Definition of Done）

**文档与原型（M0）**：
1. 文档中所有未决项清晰标注 `TBD`，并注明对应的讨论入口或决策条件。
2. Mermaid 图表节点文本如包含括号 `()`、冒号 `:` 等特殊字符，一律使用双引号包裹。
3. PR 正文包含 `Closes #<编号>`（`spike/` 除外）、变更摘要与文档同步状态。

**代码交付（M0–M4）**：
1. 通过项目配置的类型检查、无头测试与构建命令，退出码均为 `0`。
2. 无多余临时文件或构建产物（`dist/`、`node_modules/`）混入 `git status`。
3. 音频系统仅调用 `AudioHook` 空壳接口，不因缺失音频资源导致运行时报错。
4. 涉及跨次元状态流转或核心玩法变更时，同步更新文档映射表中的对应文档。

## 5. 文档同步映射表

改动左列内容或目录时，在同一 PR 内检查并同步右列文档：

| 改动内容 / 预计路径 | 对应检查与同步的文档 |
| :--- | :--- |
| 里程碑排期、人员分工、砍需求决策 | `docs/00-项目总览与70小时冲刺路线图.md` |
| 核心玩法循环、剧情主线、MVP 范围变更 | `docs/01-游戏总策划案-GDD.md` |
| `src/bridge/*`, `src/shared/*`, `src/main.ts`, 跨次元交互规则 | `docs/02-跨次元交互系统设计.md`, `docs/06-相纸之间-拍立得跨维方案.md`, `docs/09-实机演示与阶段成果总览.md` |
| `src/world2d/*`, `src/world3d/*`, `src/levels/*`, 探索/战斗/解密 | `docs/03-双世界探索与战斗解密设计.md`, `docs/09-实机演示与阶段成果总览.md`（改动主工程舞台 `whitetide-stage.ts` / `ep6-actor.ts` / `gpu-ao.ts` / `season-stage.ts` 或复用核心模块时同步更新） |
| `src/ui/*`, `public/assets/*`, 角色设定、着色器、AudioHook | `docs/04-二次元美术风格与主角设定.md`, `public/assets/models/README.md`, `docs/09-实机演示与阶段成果总览.md` |
| `public/demos/*`, `experiments/*`（`modern-room` / `season-ac-demo` / `print-transition-demo`）, `docs/figures/showcase/*` | `docs/09-实机演示与阶段成果总览.md`, `README.md`, 对应 `experiments/*/README.md` |
| `package.json`, `vite.config.*`, 引擎选型、画布架构、目录结构 | `docs/05-HTML5技术架构与多引擎评估.md` |
| 工作流、分支、Lock Path 或看板规则变更 | `AGENTS.md`, `CONTRIBUTING.md` |
