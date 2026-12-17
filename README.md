<h1 align="center">Isekai</h1>

<p align="center"><strong>3D ↔ 2D　·　HTML5 跨次元冒险游戏</strong></p>

<p align="center">
  <a href="docs/01-游戏总策划案-GDD.md">游戏总策划案</a> ·
  <a href="docs/02-跨次元交互系统设计.md">跨次元交互</a> ·
  <a href="docs/00-项目总览与70小时冲刺路线图.md">70 小时路线图</a> ·
  <a href="https://github.com/users/azwosile/projects/2/views/3">开发流转看板</a>
</p>

> **当前阶段** · [M0 双世界框架验证](https://github.com/azwosile/Isekai/milestone/1) · 5 人协作 · 70 小时 Vibe Coding（多 AI Agent 并行开发）<br>
> **技术路线** · Three.js + Canvas 2D · Vite + TypeScript · [多引擎评估](docs/05-HTML5技术架构与多引擎评估.md) · [选型讨论](https://github.com/azwosile/Isekai/discussions/2)

## 本地运行

使用 Node.js 24.12+ 和 npm，在仓库根目录运行：

```sh
npm ci
npm run dev
```

打开终端显示的地址，按 **空格** 或点击切维按钮，在「暮色山径」和「浮空神社」之间往返。移动指针可改变视角，右上角可暂停画面或切换全屏。

| 命令 | 用途 |
| :--- | :--- |
| `npm run check` | 依次执行类型检查、无头测试和生产构建，与 PR 检查一致 |
| `npm run preview` | 在本地预览构建后的 `dist/` |
| `npm test` | 运行 `src/` 下的 Node 测试 |

## 项目简介

**Isekai** 是一款面向浏览器的**二次元画风跨次元冒险游戏**。

- **主角与视角**：主角为二次元美少女，3D 侧采用第三人称视角，整体保持二次元美术画风（具体参考游戏与画风细则 `TBD`）。
- **开场设定**：游戏开场位于**现实世界（3D）**，主角因意外/抽象事件（如大运、压路机等）进入 **2D 异世界**。
- **跨维推进**：在 2D 世界进行探索、解密与战斗的过程中，遇到仅靠 2D 规则难以解决的阻碍，需借助特定媒介（如 **3D 打印机** 等）切入或回到 **3D 世界**。
- **双向跨次元闭环**：3D 世界同样包含探索、解密与战斗，两个维度之间形成双向交互闭环：
  - **3D → 2D**：在 3D 世界获取工具或直接干预场景，辅助 2D 世界的探索与推进；
  - **2D → 3D**：在 2D 世界触发机关、处理蓝图或改变局部状态，反过来协助 3D 世界的解密与探索。
- **最终目标**：在双世界之间交互推进，最终**返回现实世界**。

> **暂缓与雏形说明**：参考游戏清单、剧情细节、跨次元交互清单目前均处于雏形 / `TBD` 状态；音效与音乐在 70 小时冲刺中暂不制作，仅在架构层预留 `AudioHook` 接口。

---

## 核心跨次元循环

```mermaid
flowchart LR
    R(["现实世界 · 3D"]) -->|"意外降维"| W2D["2D 异世界"]
    W2D -->|"遇阻"| M["3D 打印机"]
    M -->|"切维"| W3D["3D 世界"]
    W3D -->|"工具投放 · 场景干预"| W2D
    W2D -->|"蓝图打印 · 机关联动"| W3D
    W3D -->|"返乡条件 (TBD)"| HOME(["返回现实"])
    classDef reality fill:#fef3c7,stroke:#d97706,color:#78350f
    classDef flat fill:#ede9fe,stroke:#8b5cf6,color:#4c1d95
    classDef space fill:#cffafe,stroke:#0891b2,color:#164e63
    classDef printer fill:#ffe4e6,stroke:#f43f5e,color:#881337
    class R,HOME reality
    class W2D flat
    class W3D space
    class M printer
```

---

## 70 小时 · 5 人协作流程

| [M0 · 定型](https://github.com/azwosile/Isekai/milestone/1) | [M1 · 双世界竖切](https://github.com/azwosile/Isekai/milestone/2) | [M2 · 双向联调](https://github.com/azwosile/Isekai/milestone/3) | [M3 · 关卡与表现](https://github.com/azwosile/Isekai/milestone/4) | [M4 · 封版交付](https://github.com/azwosile/Isekai/milestone/5) |
| :---: | :---: | :---: | :---: | :---: |
| 0–8h | 8–28h | 28–50h | 50–64h | 64–70h |

```text
Discussions (讨论与 TBD 决策)
   -> Issue (开发工序单 / 策划提案 + Lock Path)
      -> Projects (看板状态追踪)
         -> Branch (独立分支 + AI Agent 开发)
            -> PR (关联 Closes # + 同步 docs/)
               -> main (分级审阅合并)
```

- **Agent 执行契约**：所有 AI Agent 开工前须阅读 [`AGENTS.md`](AGENTS.md)。
- **协作与治理指南**：团队分工、看板流转与合并策略见 [`CONTRIBUTING.md`](CONTRIBUTING.md)。

---

## 仓库文档索引

| 文档 | 内容摘要 | 状态 |
| :--- | :--- | :--- |
| [`AGENTS.md`](AGENTS.md) | 5 人多 Agent 并行开发契约、Lock Path 协议、文档同步映射表 | 已就绪 |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | 70 小时协作流、Discussions→Issue→PR 规范与分级合并策略 | 已就绪 |
| [`docs/00-项目总览与70小时冲刺路线图.md`](docs/00-项目总览与70小时冲刺路线图.md) | 5 人分工角色建议、M0–M4 里程碑时间盒、风控与砍需求原则 | 草案 / 持续更新 |
| [`docs/01-游戏总策划案-GDD.md`](docs/01-游戏总策划案-GDD.md) | 核心卖点、故事线雏形、核心循环、MVP 范围与 Non-Goals | 草案 / TBD |
| [`docs/02-跨次元交互系统设计.md`](docs/02-跨次元交互系统设计.md) | `3D -> 2D` 与 `2D -> 3D` 交互矩阵、维度媒介、状态与事件总线草案 | 草案 / TBD |
| [`docs/03-双世界探索与战斗解密设计.md`](docs/03-双世界探索与战斗解密设计.md) | 2D 与 3D 双世界操作、探索、解密、战斗规则与体验对比 | 草案 / TBD |
| [`docs/04-二次元美术风格与主角设定.md`](docs/04-二次元美术风格与主角设定.md) | 美少女主角设定雏形、三渲二与 2D 衔接、参考游戏清单、AudioHook | 草案 / TBD |
| [`docs/05-HTML5技术架构与多引擎评估.md`](docs/05-HTML5技术架构与多引擎评估.md) | 引擎实测、双画布架构、适配器与并行开发目录 | M0 已选型 |

---

## GitHub 协作入口

- **开放讨论与 TBD 决策**：[GitHub Discussions](https://github.com/azwosile/Isekai/discussions) — 引擎选型投票、跨次元交互点子、参考游戏收集、剧情讨论。
- **任务单与策划单**：[GitHub Issues](https://github.com/azwosile/Isekai/issues) — 使用模板创建 Agent 开发工序单或策划提案。
- **70h 冲刺看板** · 在[开发流转看板](https://github.com/users/azwosile/projects/2/views/3)认领 `Ready` 任务，在[70h 看板](https://github.com/users/azwosile/projects/2/views/1)查看分工与依赖。
- **代码与文档评审**：[Pull Requests](https://github.com/azwosile/Isekai/pulls) — 所有改动通过 PR 合入 `main`。
