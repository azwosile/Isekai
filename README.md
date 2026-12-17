<h1 align="center">Isekai</h1>

<p align="center"><strong>3D ↔ 2D　·　HTML5 跨次元冒险游戏</strong></p>

<p align="center">
  <a href="docs/06-相纸之间-拍立得跨维方案.md">相纸之间</a> ·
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

## 相纸之间

主角被困在一张自拍里。她敲不开正面，却看见隔壁森林的一片叶子飘进来。玩家从侧面走出相片，伸出去的手先变成插画。松开按键，身体可以停在两种画风之间。向左退一步，立体光影又回来了。

[![从立体书房跨入平面森林的玩法示意](docs/figures/passage.svg)](docs/06-相纸之间-拍立得跨维方案.md)

[分镜与操作规格](docs/06-相纸之间-拍立得跨维方案.md) · [原型讨论 #32](https://github.com/azwosile/Isekai/discussions/32) · [主线接入 #34](https://github.com/azwosile/Isekai/issues/34)

**当前进度**　独立样例已验证四张相片、双向跨缝和 15 枚星光。仓库内运行的是前述双画布预览。M1 先用授权占位角色完成书房与森林的双向通行。

## 核心跨次元循环

```mermaid
flowchart LR
    A["书房自拍"] --> B["第一张相片 · 3D 书房"]
    B <-->|"玩家横移过缝"| C["第二张相片 · 2D 森林"]
    B -->|"操作实物改变通路"| D["风景画片中的探索与战斗"]
    C --> D
    D -->|"画中机关改变书房"| B
    B -->|"完成返乡条件"| E["回到现实"]
```

[完整关卡提案](docs/01-游戏总策划案-GDD.md)包括接桥、供电与返乡。后半段机制和世界数量仍在 [#4](https://github.com/azwosile/Isekai/discussions/4)、[#5](https://github.com/azwosile/Isekai/discussions/5) 和 [#31](https://github.com/azwosile/Isekai/discussions/31) 讨论。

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
| [`docs/06-相纸之间`](docs/06-相纸之间-拍立得跨维方案.md) | 拍立得分镜、侧向过缝、双向联动提案与验收清单 | 独立原型已验证 · 待接入 |

---

## GitHub 协作入口

- **开放讨论与 TBD 决策**：[GitHub Discussions](https://github.com/azwosile/Isekai/discussions) — 跨缝反馈、世界数量、正式角色与返乡结局。
- **任务单与策划单**：[GitHub Issues](https://github.com/azwosile/Isekai/issues) — 使用模板创建 Agent 开发工序单或策划提案。
- **70h 冲刺看板** · 在[开发流转看板](https://github.com/users/azwosile/projects/2/views/3)认领 `Ready` 任务，在[70h 看板](https://github.com/users/azwosile/projects/2/views/1)查看分工与依赖。
- **代码与文档评审**：[Pull Requests](https://github.com/azwosile/Isekai/pulls) — 所有改动通过 PR 合入 `main`。
