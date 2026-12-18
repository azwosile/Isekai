<h1 align="center">Isekai</h1>

<p align="center"><strong>3D 现实房间 ↔ 2D 异世界画片　·　HTML5 跨次元冒险游戏</strong></p>

<p align="center">
  <a href="docs/01-游戏总策划案-GDD.md">游戏总策划案</a> ·
  <a href="docs/02-跨次元交互系统设计.md">跨次元交互</a> ·
  <a href="docs/04-二次元美术风格与主角设定.md">主角希尔薇娅与美术</a> ·
  <a href="docs/06-相纸之间-拍立得跨维方案.md">开场跨缝分镜</a> ·
  <a href="docs/07-AI接手手册-相纸之间渲染实现.md">跨缝实现</a> ·
  <a href="docs/08-白潮回廊-3D异世界场景渲染.md">3D 场景渲染</a> ·
  <a href="docs/00-项目总览与70小时冲刺路线图.md">70 小时路线图</a> ·
  <a href="https://github.com/users/azwosile/projects/2/views/3">开发流转看板</a>
</p>

> **当前阶段** · [M0 方案收口 / M1 竖切准备](https://github.com/azwosile/Isekai/milestone/1) · 5 人协作 · 70 小时 Vibe Coding（多 AI Agent 并行开发）<br>
> **技术路线** · Three.js + Canvas 2D · Vite + TypeScript · [多引擎评估](docs/05-HTML5技术架构与多引擎评估.md) · [选型讨论](https://github.com/azwosile/Isekai/discussions/2)

## 本地运行

使用 Node.js 24.12+ 和 npm，在仓库根目录运行：

```sh
npm ci
npm run dev
```

打开终端显示的地址即可运行当前双画布框架预览（按 **空格** 或点击切维按钮在默认预览场景间往返，移动指针改变视角，右上角可暂停或全屏）。正式玩法关卡将在 M1 经 [#34](https://github.com/azwosile/Isekai/issues/34) 接入同一主循环。

| 命令 | 用途 |
| :--- | :--- |
| `npm run check` | 依次执行类型检查、无头测试和生产构建，与 PR 检查一致 |
| `npm run preview` | 在本地预览构建后的 `dist/` |
| `npm test` | 运行 `src/` 下的 Node 测试 |

## 核心创意：相纸之间 × 3D 打印返乡

主角**希尔薇娅（Sylvia，cos 魔法少女）**在类似《米塔》但复杂度降低的 3D 现实房间里举起拍立得自拍，被相机拍进了相片里。正面敲不开，隔壁画片的一片落叶飘了进来——**开场保留「侧边半身跨缝」演出**，由玩家操作她从相片侧边走入 **2D 异世界**。

进入 2D 异世界后，希尔薇娅可以通过**小型 3D 打印机**把自己打印成约 **15–20 cm 的 Q 版手办模型**回到 3D 现实房间的书桌上，直接推拉桌上的 2D 相片、调整台灯与拿取精选日用品帮 2D 解密，再走到相片边缘按 `E` 钻回画片继续 2D 探险与轻战斗；2D 侧则通过机关通电与蓝图打印零件，帮 Q 版手办打通前往房间角落**超大 3D 打印机**的路径，最终把**完整等身模型**打印回现实世界。

[![从立体房间跨入平面画片的开场机制示意](docs/figures/passage.svg)](docs/06-相纸之间-拍立得跨维方案.md)

[完整主线与机关设计](docs/01-游戏总策划案-GDD.md) · [开场跨缝分镜](docs/06-相纸之间-拍立得跨维方案.md) · [原型讨论 #32](https://github.com/azwosile/Isekai/discussions/32) · [主线接入 #34](https://github.com/azwosile/Isekai/issues/34)

**当前进度**　双画布框架（[#9](https://github.com/azwosile/Isekai/issues/9)）、跨次元共享状态机（[#10](https://github.com/azwosile/Isekai/issues/10)）与开场跨缝独立样例（[#33](https://github.com/azwosile/Isekai/issues/33)）已完成；原创主角希尔薇娅的等身版与 Q 版 3D 模型（Blender → `.glb`）正在制作中。2 个核心世界（`reality_3d` 与 `world_2d`）、严格定点穿梭与 3D 无战斗原则已拍板；**2D 异世界画片的场景数量与具体地名/主题仍为 TBD**，欢迎继续讨论。

## 核心跨次元循环

```mermaid
flowchart LR
    A["3D 现实房间 · 希尔薇娅自拍"] --> B["开场演出 · 侧边半身跨缝入画"]
    B --> C["2D 异世界 · 探索 / 轻战斗 / 机关"]
    C -->|"2D 小型 3D 打印终端"| D["3D 现实书桌 · 15-20cm Q 版手办"]
    D -->|"靠相片按 E 钻回画片"| C
    D -->|"推相片 / 调台灯 / 投精选日用品"| C
    C -->|"供电 / 传蓝图打印 3D 实体零件"| D
    D -->|"沿简化路径抵达房角超大 3D 打印机"| E["打印完整等身希尔薇娅 · 回归现实"]
```

完整提案与 70h MVP 范围见 [游戏总策划案](docs/01-游戏总策划案-GDD.md) 与 [跨次元交互系统设计](docs/02-跨次元交互系统设计.md)。队友整理的 24 件日用品联动清单见 [Discussion #36](https://github.com/azwosile/Isekai/discussions/36)（MVP 精选 1–2 件，其余收编 P2 扩展池）。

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
| [`docs/00-项目总览与70小时冲刺路线图.md`](docs/00-项目总览与70小时冲刺路线图.md) | 5 人分工角色、M0–M4 里程碑时间盒、风控与砍需求原则 | 主线已定型 / 持续更新 |
| [`docs/01-游戏总策划案-GDD.md`](docs/01-游戏总策划案-GDD.md) | 希尔薇娅自拍入画 + Q 版 3D 打印 + 超大打印机返乡主线与 MVP 范围 | 主线已定型 / 2D 场景 TBD |
| [`docs/02-跨次元交互系统设计.md`](docs/02-跨次元交互系统设计.md) | 开场跨缝 + 严格定点穿梭、双向机关 MVP、#36 日用品扩展池与共享状态契约 | 交互框架已定型 |
| [`docs/03-双世界探索与战斗解密设计.md`](docs/03-双世界探索与战斗解密设计.md) | 2D 横版探索与解谜辅助型轻战斗、3D 微缩 Q 版手办书桌解谜（3D 无战斗） | 规则已定型 / 2D 场景 TBD |
| [`docs/04-二次元美术风格与主角设定.md`](docs/04-二次元美术风格与主角设定.md) | 希尔薇娅（cos 魔法少女）视觉锚点、等身/Q 版 Blender→glTF 管线与 AudioHook | 主角基准已定 / 制作中 |
| [`docs/05-HTML5技术架构与多引擎评估.md`](docs/05-HTML5技术架构与多引擎评估.md) | 引擎实测、双画布架构、适配器、glTF 接入与双阶段切维设计 | M0 已选型 |
| [`docs/06-相纸之间-拍立得跨维方案.md`](docs/06-相纸之间-拍立得跨维方案.md) | 开场拍立得分镜、一次性侧边半身跨缝规格、定点穿梭接线与回归清单 | 开场规格已锁定 · 待接入 |
| [`docs/07-AI接手手册-相纸之间渲染实现.md`](docs/07-AI接手手册-相纸之间渲染实现.md) | 下一 AI 的代码地图、分阶段渲染顺序、接缝接口、验收、性能和素材边界 | 接手执行手册 |
| [`docs/08-白潮回廊-3D异世界场景渲染.md`](docs/08-白潮回廊-3D异世界场景渲染.md) | 3D 异世界绘本场景的可运行参考、四套材质色板、树影、水面倒影、远景雾与移植验收 | 独立美术实验 · 可复现 |

---

## GitHub 协作入口

- **开放讨论与 TBD 决策**：[GitHub Discussions](https://github.com/azwosile/Isekai/discussions) — 2D 异世界场景数量与主题地名、#36 日用品 MVP 终选与细节反馈。
- **任务单与策划单**：[GitHub Issues](https://github.com/azwosile/Isekai/issues) — 使用模板创建 Agent 开发工序单或策划提案。
- **70h 冲刺看板** · 在[开发流转看板](https://github.com/users/azwosile/projects/2/views/3)认领 `Ready` 任务，在[70h 看板](https://github.com/users/azwosile/projects/2/views/1)查看分工与依赖。
- **代码与文档评审**：[Pull Requests](https://github.com/azwosile/Isekai/pulls) — 所有改动通过 PR 合入 `main`。
