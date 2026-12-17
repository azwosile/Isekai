# CONTRIBUTING.md — 5 人 70 小时协作指南

本仓库采用 **GitHub 原生轻量化协作流**（Discussions → Issues → Projects → Branch → PR），目标是在 **70 小时 Vibe Coding** 周期内提升 5 人与多 AI Agent 的并行效率，降低沟通开销与合并冲突风险。

---

## 1. 协作主链路

```text
1. Discussions 开放讨论 / TBD 决策
      ↓ 达成共识
2. Issue 建单（开发工序单 / 策划提案）
      ↓ 贴标签 & 声明 Lock Path
3. GitHub Projects 看板流转
      ↓ 认领并设 Assignee
4. 独立分支 + AI Agent 开发
      ↓ 自测 & 同步 docs/
5. Pull Request（Closes #编号）
      ↓ 分级审阅合并
6. main 分支集成 & 里程碑验收
```

### 各环节职责
- **[Discussions](https://github.com/azwosile/Isekai/discussions)**：开放性讨论的统一入口，用于 HTML5 引擎选型投票、跨次元交互构想、参考游戏收集、剧情讨论与需求裁减。未收敛的方向性讨论不在 Issue 中展开。
- **[Issues](https://github.com/azwosile/Isekai/issues)**：可执行任务的统一入口。
  - 开发与架构任务使用 `Agent 开发工序单`（`agent_task.yml`），须填写所属维度、`Lock Path`、`Blocked By` 与验收标准。
  - 有前置任务时，在 Issue 的 `Relationships` 中关联 `Blocked by`，看板 `Blocked By` 栏同步填写编号。
  - 玩法、美术与剧情收敛使用 `策划与设计提案`（`design_proposal.yml`）。
- **[Projects](https://github.com/users/azwosile/projects/2/views/3)** · 开发流转看板按 6 个状态追踪任务进度。
  1. `Inbox / TBD`（待细化或等待前置依赖）
  2. `Spec / Spike`（方案讨论、契约设计或原型验证）
  3. `Ready`（前置 Issue 已完成，Lock Path 明确，可认领）
  4. `In Progress`（已设 Assignee，独立分支开发中）
  5. `PR Review`（已提请审阅，等待合并）
  6. `Done`（已完成验收，Issue 已关闭）

---

## 2. 分级合并策略

为减少 70 小时冲刺期间的等待阻塞，PR 按影响范围分为两级：

| 级别 | 适用范围 | 合并要求 |
| :--- | :--- | :--- |
| **L1 快速通道** | 纯文档更新（`docs/`）、仅触及自身 `Lock Path` 内的独立功能模块、非破坏性新增资源或数据文件 | 作者自查 DoD 勾选完毕且本地检查通过后，**可由作者直接 Squash Merge**（并在团队群内同步） |
| **L2 人工审阅通道** | 修改跨次元共享契约（`DimensionState` / `CrossDimEvent`）、修改 `Lock Path` 之外的共享热点文件、引擎脚手架变更、删除已有玩法或文档 | **须至少 1 名其他成员 Review Approve** 后合并，避免影响其他并行分支 |

- 统一使用 **Squash and merge** 保持 `main` 提交历史线性清晰，合并后删除远端特性分支。
- `spike/*` 探索原型分支仅用于技术验证与演示，**不直接合入 `main`**；验证完成后将结论整理进 `docs/` 并按正式 Issue 迁移或重写代码。

---

## 3. 70 小时冲刺协作约定

1. **控制 PR 粒度** · 较大的 Issue 可按验收点拆成 **1–3 小时** 能交付的子任务，分别关联对应的 PR。
2. **同步与认领** · 在 `main` 上执行 `git pull origin main`，用 `gh pr list --state open --json number,files` 查看开放 PR 的改动文件，与 `In Progress` 任务的 `Lock Path` 逐项核对。
3. **契约先行，Mock 解耦**：3D 与 2D 模块不互相等待成品。在 M0/M1 尽早确定 `DimensionState` 与 `CrossDimEvent` 接口后，各方使用 Mock 数据独立推进，在 M2 集中联调。
4. **同步节奏**：
   - 每个里程碑节点（M0 8h / M1 28h / M2 50h / M3 64h / M4 70h）进行一次 **10 分钟短同步**，核对接口变更与砍需求清单。
   - 其余时间通过 GitHub Issue / PR 评论异步沟通。
5. **暂缓项纪律**：音效与 BGM 在 70 小时内不安排制作，仅保留 `AudioHook` 调用接口；参考游戏与美术细则未定前，先用白模/色块及明确占位推进玩法验证。

---

## 4. Commit 规范（Conventional Commits 简版）

- `feat(3d): ...` / `feat(2d): ...` / `feat(bridge): ...` — 新功能
- `fix(...): ...` — 缺陷修复
- `docs(...): ...` — 文档增删改
- `refactor(contract): ...` — 跨次元契约或架构重构
- `chore(...): ...` — 工程配置、模板与脚手架
- `spike(...): ...` — 仅用于探索原型分支
