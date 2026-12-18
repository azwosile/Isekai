# AGENTS.md — Isekai 多 Agent 并行开发执行契约

本仓库为 **Isekai**（HTML5 二次元 3D ↔ 2D 跨次元冒险游戏），由 **5 人小队在 70 小时内** 驱动多款 AI 编码 Agent 并行开发。本文件为所有 Agent 的唯一执行契约；人类治理、看板流转与合并规则见 [`CONTRIBUTING.md`](CONTRIBUTING.md)。

## 0. 当前阶段（M1 双世界竖切实机推进中）

- 已选定 **Three.js + Canvas 2D 双画布**，引擎对比和接入方式见 [技术架构](docs/05-HTML5技术架构与多引擎评估.md)。
- **实机演示与阶段成果总入口**：从 [09 · 实机演示与阶段成果总览](docs/09-实机演示与阶段成果总览.md) 进入。仓库已落地 **9 份离线可玩单页演示**（[`public/demos/`](public/demos/index.html)，开发服访问 `/demos/`）：四季回廊 v2（`season-ac-demo.html`）、相纸升维·蓝光云图 2D→3D 打印过渡（`print-transition-demo.html`）、2D《金叶回廊》（`ginkgo-atrium.html`）、3D 午夜公寓与客厅巨型相片桌（`modern-room-explore.html`）、Q 版希尔薇娅 18.1 cm 绑骨试装（`sylvia-q-preview.html`），以及 EP6 等身希尔薇娅四份离线演示（`sylvia-full-studio.html`、`sylvia-full-room.html`〔早期卧室快照，不含客厅〕、`sylvia-full-whitetide.html`、`sylvia-full-living-roam.html`〔全屋扩建客厅与巨桌自由漫游，当前为独立打包产物、待后续抽离构建源码〕）。
- **已抽离的主线模块与资产**（共 **35 项单测**，开发 M1/M2 功能时直接复用，避免重复造轮子）：
  - 2D 六段四季《汐》确定性物理（严格无二段跳 + 1 次可充能空中冲刺）：[`src/world2d/season-course.ts`](src/world2d/season-course.ts)（含 6 项单测）；完整演示工程与图集：[`experiments/season-ac-demo/`](experiments/season-ac-demo/README.md)。
  - 2D→3D 可复用 5 层蓝光云图打印特效（仅依赖 `three`，适用于迷你/巨型 3D 打印机）：[`src/world3d/print-fx.ts`](src/world3d/print-fx.ts)（含 2 项单测）；完整演示工程：[`experiments/print-transition-demo/`](experiments/print-transition-demo/README.md)。
  - 2D 早期风铃连跳与轻量机制守卫物理：[`src/world2d/ginkgo-course.ts`](src/world2d/ginkgo-course.ts)（含 5 项单测）；2D 首屏适配器基线：[`src/world2d/preview.ts`](src/world2d/preview.ts) + [`examples/amber-forest.html`](examples/amber-forest.html)（PR #38）。
  - 3D 巨型相片桌阶段 B（15–20 cm Q 版手办）坐标与道具锚点：[`src/world3d/tabletop-anchors.ts`](src/world3d/tabletop-anchors.ts)（含 5 项单测）；午夜公寓模块化 TS/GLSL 源码快照：[`experiments/modern-room/`](experiments/modern-room/README.md)。
  - 轻量化 Q 版希尔薇娅 Web GLB：[`public/assets/models/sylvia-q-ep4-web.glb`](public/assets/models/sylvia-q-ep4-web.glb)（`4.08 MB`、40 骨骼、18 弹簧骨、4 条内置动作 `Idle/Walk/Jump/Interact`、18.1 cm 桌面比例，规格与 `GLTFLoader` 接入见 [`public/assets/models/README.md`](public/assets/models/README.md)）。
  - 等身希尔薇娅 EP6 双档 Web GLB 与加载器：[`public/assets/models/sylvia-full-high.glb`](public/assets/models/sylvia-full-high.glb)（`4.79 MB`）/ [`sylvia-full-low.glb`](public/assets/models/sylvia-full-low.glb)（`2.39 MB`，Meshopt 压缩，76 骨骼、13 形态键 + 视线控制、`Wave` Clip 总长 `2.5 s`、`pose()` 滑杆采样前 `0.72 s`），经 [`src/world3d/sylvia-full.ts`](src/world3d/sylvia-full.ts)（含 5 项单测）加载自定义显示 sRGB 白潮 NPR 着色器。
- **已锁定故事主题（《试印版人生》）**：爱做手办的少女**希尔薇娅（cos 魔法少女）**发明了能将照片人物直接打印到现实的「造物相机」，试着给自己打一个同款手办时相机故障将她本人作为素材吸入相纸，卷入桌上绘本参考相片（2D 异世界）；因模型数据不全，小型 3D 打印机只能先打出 **15–20 cm Q 版试印样品**回桌面（客厅巨型相片桌）借助现实物件修整素材，需回相片找回缺失立体信息与完整 1:1 模型蓝图，终局在房角超大 3D 打印机完成 1:1 正式打印并弹出提示**「打印完成，请为本次服务评分。」**（详见 [Discussion #5](https://github.com/azwosile/Isekai/discussions/5) 与 [GDD](docs/01-游戏总策划案-GDD.md)）。
- **已锁定玩法与视角规则**：全作保留 **2 个核心世界**（3D 现实房间 `reality_3d` + 2D 绘本素材画片 `world_2d`，砍独立 3D 异世界）；3D 侧采用**两阶段合一**（开场第一人称探索午夜公寓及客厅巨型相片桌 → 小型 3D 打印机打出 15–20 cm Q 版试印样品后切为第三人称桌面纯解谜，3D 无战斗 → 终局房角超大 3D 打印机 1:1 正式打印返乡）；2D 侧采用**两者融合**（《汐》式空中砍风铃接力跳台 + **1 种轻量机制守卫**），且移动规则锁定为**严格无二段跳（精准单跳 + 1 次可充能空中冲刺 + 挥斩/下劈借力）**。入画沿用**「拍什么，什么就进画片」拍立得自拍入画**规则，2D→3D 打印切维统一采用**蓝光云图逐层打印过渡**（`src/world3d/print-fx.ts`，零硬切）。详见 [GDD](docs/01-游戏总策划案-GDD.md)、[02 · 跨次元交互](docs/02-跨次元交互系统设计.md) 与 [03 · 双世界设计](docs/03-双世界探索与战斗解密设计.md)。
- **早期渲染参考与跨缝实现**：白潮绘本光照与四套材质色板见 [08 · 白潮回廊渲染手册](docs/08-白潮回廊-3D异世界场景渲染.md) 与 [色板 JSON](docs/figures/white-tide/palettes.json)；拍立得与开场侧边半身跨缝见 [06 · 相纸之间](docs/06-相纸之间-拍立得跨维方案.md) 与 [07 · 渲染接手手册](docs/07-AI接手手册-相纸之间渲染实现.md)。
- 引擎与画面原型沿用 `spike/<issue>-<slug>` 分支。剩余未定项（2D 正式素材场景主题与地名 [#31](https://github.com/azwosile/Isekai/discussions/31)、`#36` / `#47` 1–2 件 MVP 跨维日用品/纸面谜题、`#6` `AudioHook` 最终事件名）标注 `TBD` 并关联 [Discussions](https://github.com/azwosile/Isekai/discussions)。

## 1. 命令速查

使用 Node.js 24.12+，在仓库根目录运行 `npm run check` 可复现 PR 检查。

| 用途 | 命令 | 说明 |
| :--- | :--- | :--- |
| 安装依赖 | `npm ci` | 按锁文件安装 |
| 本地开发 | `npm run dev` | 启动本地开发服务器 |
| 类型检查 | `npm run typecheck` | 须零错误 |
| 构建验证 | `npm run build` | 验证无打包与资源引用错误 |
| 核心状态测试 | `npm test` | 验证跨次元状态机与事件总线无头回归 |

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
- 3D 世界模块：`src/world3d/**`
- 2D 世界模块：`src/world2d/**`
- 跨次元桥接与共享状态：`src/bridge/**`、`src/shared/**`
- 二次元美术资源与 UI：`src/ui/**`、`public/assets/**`
- 关卡与数据配置：`src/levels/**`、`src/data/**`

### 3.2 跨次元共享状态契约变更规范

以下文件属于**跨次元共享契约与单体热点文件**（建议同一时间仅单分支修改）：
- 共享契约（预计路径）：`src/shared/state/`、`src/shared/audioHook.ts`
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
| `src/bridge/*`, `src/shared/*`, 跨次元交互规则 | `docs/02-跨次元交互系统设计.md`, `docs/06-相纸之间-拍立得跨维方案.md` |
| `src/world2d/*`, `src/world3d/*`, `src/levels/*`, 探索/战斗/解密 | `docs/03-双世界探索与战斗解密设计.md`, `docs/09-实机演示与阶段成果总览.md`（若改动 `season-course.ts`、`ginkgo-course.ts`、`print-fx.ts`、`sylvia-full.ts` 或 `tabletop-anchors.ts`） |
| `src/ui/*`, `public/assets/*`, 角色设定、着色器、AudioHook | `docs/04-二次元美术风格与主角设定.md`, `public/assets/models/README.md` |
| `public/demos/*`, `experiments/*`（`modern-room` / `season-ac-demo` / `print-transition-demo`）, `docs/figures/showcase/*` | `docs/09-实机演示与阶段成果总览.md`, `README.md`, 对应 `experiments/*/README.md` |
| `package.json`, `vite.config.*`, 引擎选型、画布架构、目录结构 | `docs/05-HTML5技术架构与多引擎评估.md` |
| 工作流、分支、Lock Path 或看板规则变更 | `AGENTS.md`, `CONTRIBUTING.md` |
