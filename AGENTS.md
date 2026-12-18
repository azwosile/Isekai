# AGENTS.md — Isekai 多 Agent 并行开发执行契约

本仓库为 **Isekai**（HTML5 二次元 3D ↔ 2D 跨次元冒险游戏），由 **5 人小队在 70 小时内** 驱动多款 AI 编码 Agent 并行开发。本文件为所有 Agent 的唯一执行契约；人类治理、看板流转与合并规则见 [`CONTRIBUTING.md`](CONTRIBUTING.md)。

## 0. 当前阶段（M0 收口 · M1 竖切准备）

- 已选定 **Three.js + Canvas 2D 双画布**，引擎对比和接入方式见 [技术架构](docs/05-HTML5技术架构与多引擎评估.md)。
- **3D 异世界场景画风**（白潮回廊、三渲二、场景光影、水面、青瓷等四套材质色板）从 [08 · 白潮回廊渲染手册](docs/08-白潮回廊-3D异世界场景渲染.md) 进入。可提取独立源码复现，主分支自带实机对照图与 [色板 JSON](docs/figures/white-tide/palettes.json)。
- **拍立得与 3D → 2D 跨缝**（相纸滤镜、人物分色、半身裁切和输入交接）从 [07 · 相纸之间渲染接手手册](docs/07-AI接手手册-相纸之间渲染实现.md) 进入，分镜见 [06 · 相纸之间](docs/06-相纸之间-拍立得跨维方案.md)。若只说“以前的 3D 异世界场景”，优先读 08。
- 主线已确定为 **2 个核心世界**（简化《米塔》风 3D 现实房间 `reality_3d` + 2D 异世界画片 `world_2d`）、主角 **希尔薇娅（cos 魔法少女）**、**开场保留侧边半身跨缝 + 日常经小型 3D 打印机打出 Q 版手办定点穿梭 + 终局超大 3D 打印机返乡**，详见 [GDD](docs/01-游戏总策划案-GDD.md)。
- 引擎与画面原型沿用 `spike/<issue>-<slug>` 分支。未定项（如 2D 异世界画片数量与具体地名）标注 `TBD` 并关联 [Discussions](https://github.com/azwosile/Isekai/discussions)。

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
| `src/world2d/*`, `src/world3d/*`, `src/levels/*`, 探索/战斗/解密 | `docs/03-双世界探索与战斗解密设计.md` |
| `src/ui/*`, `public/assets/*`, 角色设定、着色器、AudioHook | `docs/04-二次元美术风格与主角设定.md` |
| `package.json`, `vite.config.*`, 引擎选型、画布架构、目录结构 | `docs/05-HTML5技术架构与多引擎评估.md` |
| 工作流、分支、Lock Path 或看板规则变更 | `AGENTS.md`, `CONTRIBUTING.md` |
