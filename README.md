<h1 align="center">Isekai</h1>

<p align="center"><strong>《试印版人生》· 3D 现实房间 ↔ 2D 异世界画片　·　HTML5 跨次元冒险游戏</strong></p>

<p align="center">
  <a href="docs/09-实机演示与阶段成果总览.md">实机演示</a> ·
  <a href="docs/01-游戏总策划案-GDD.md">游戏总策划案</a> ·
  <a href="docs/02-跨次元交互系统设计.md">跨次元交互</a> ·
  <a href="docs/04-二次元美术风格与主角设定.md">主角与美术</a> ·
  <a href="docs/06-相纸之间-拍立得跨维方案.md">开场跨缝分镜</a> ·
  <a href="docs/00-项目总览与70小时冲刺路线图.md">70 小时路线图</a> ·
  <a href="https://github.com/azwosile/Isekai/discussions/5">故事主题 #5</a> ·
  <a href="https://github.com/users/azwosile/projects/2/views/3">开发看板</a>
</p>

> **当前阶段** · [M1 双世界竖切实机推进中](https://github.com/azwosile/Isekai/milestone/2) · 4 份可玩实机演示（含 3D 拍空调入画 ↔ 2D 四季联调）与 Web 级 Q 版希尔薇娅模型（3.89 MiB GLB）已落地 · 5 人 70 小时多 AI Agent 协作<br>
> **技术路线** · Three.js + Canvas 2D · Vite + TypeScript · [多引擎评估](docs/05-HTML5技术架构与多引擎评估.md) · [选型讨论 #2](https://github.com/azwosile/Isekai/discussions/2) · [实机成果总览](docs/09-实机演示与阶段成果总览.md)

## 实机成果与可玩演示

当前仓库已集成 **4 份零外链离线实机演示**、**演示总览入口**与 **Web 级 Q 版希尔薇娅 GLB 模型**。本地拉取后只需一步即可浏览全部演示：

```sh
npm ci
npm run dev
# 启动后访问 /demos/ 打开实机演示中心，或访问 / 预览双画布主框架
```

也可以直接双击以下单页文件离线运行（无需构建或联网）：[`public/demos/index.html`](public/demos/index.html) · [`season-ac-demo.html`](public/demos/season-ac-demo.html) · [`ginkgo-atrium.html`](public/demos/ginkgo-atrium.html) · [`modern-room-explore.html`](public/demos/modern-room-explore.html) · [`sylvia-q-preview.html`](public/demos/sylvia-q-preview.html) · 详细参数与键位见 [09 · 实机演示与阶段成果总览](docs/09-实机演示与阶段成果总览.md)。

<table>
  <tr>
    <td width="33%" align="center">
      <a href="docs/09-实机演示与阶段成果总览.md">
        <img src="docs/figures/showcase/ginkgo-pogo.jpg" alt="2D 金叶回廊空中砍风铃连跳实机" />
      </a>
      <br />
      <strong>2D《金叶回廊》· 风铃借力连跳</strong><br />
      <sub>《汐》式空中击铃刷新二段跳/冲刺 + 轻量机制守卫与怀表时停 · <a href="public/demos/ginkgo-atrium.html">离线包 (3.78 MB)</a></sub>
    </td>
    <td width="33%" align="center">
      <a href="docs/09-实机演示与阶段成果总览.md">
        <img src="docs/figures/showcase/room-living-moon.jpg" alt="3D 午夜公寓与客厅巨型相片桌全景" />
      </a>
      <br />
      <strong>3D 午夜公寓 · 客厅巨型相片桌</strong><br />
      <sub>第一人称自由探索、卧室-客厅连通、4.4 × 2.05 m 橡木相片桌 · <a href="public/demos/modern-room-explore.html">离线包 (5.00 MB)</a></sub>
    </td>
    <td width="33%" align="center">
      <a href="docs/09-实机演示与阶段成果总览.md">
        <img src="docs/figures/showcase/room-photo-table.jpg" alt="巨型相片桌桌面叠层相纸与道具特写" />
      </a>
      <br />
      <strong>巨型相片桌 · 桌面相纸与道具</strong><br />
      <sub>64 帧手绘拍立得图集放大检视、怀表/剪刀/磁铁/台灯与房角巨型打印机</sub>
    </td>
  </tr>
  <tr>
    <td width="33%" align="center">
      <a href="docs/09-实机演示与阶段成果总览.md">
        <img src="docs/figures/showcase/sylvia-q-face.jpg" alt="Q 版希尔薇娅面部渐变瞳与对称睫毛特写" />
      </a>
      <br />
      <strong>Q 版希尔薇娅 · 轻量化 Web GLB</strong><br />
      <sub>3.89 MiB / 40 骨骼 / 18 弹簧骨 / 4 动作 / WebP 贴图 · <a href="public/assets/models/sylvia-q-ep4-web.glb">模型文件</a></sub>
    </td>
    <td width="33%" align="center">
      <a href="docs/09-实机演示与阶段成果总览.md">
        <img src="docs/figures/showcase/sylvia-q-workbench.jpg" alt="Q 版希尔薇娅 18.1 cm 站立于白潮月蓝书桌" />
      </a>
      <br />
      <strong>18.1 cm 桌面手办 · 白潮书桌试装</strong><br />
      <sub>15–20 cm 桌面尺度验证、实时头发/呆毛/丝带物理与四套配光 · <a href="public/demos/sylvia-q-preview.html">离线包 (8.00 MiB)</a></sub>
    </td>
    <td width="33%" align="center">
      <a href="docs/09-实机演示与阶段成果总览.md">
        <img src="docs/figures/showcase/ginkgo-desk-3d.jpg" alt="2D 金叶回廊切回 3D 书桌一镜到底" />
      </a>
      <br />
      <strong>2D ↔ 3D 书桌切换 · 状态保留</strong><br />
      <sub>终点小型 3D 打印机切回桌面保留实时 2D 相片，按 E 往返画中</sub>
    </td>
  </tr>
  <tr>
    <td width="33%" align="center">
      <a href="docs/09-实机演示与阶段成果总览.md#24-四季回廊--3d-拍空调入画--2d-四季汐跳台联调v1">
        <img src="docs/figures/showcase/season-ac-3d.jpg" alt="3D 客厅巨型相片桌 Q 版希尔薇娅、空调遥控器与拍立得" />
      </a>
      <br />
      <strong>四季回廊 · 3D 桌面 Q 版联调</strong><br />
      <sub>真实白潮客厅相片桌 + 18.1 cm Q 版手办拾取空调遥控器 · <a href="public/demos/season-ac-demo.html">离线包 (7.91 MiB)</a></sub>
    </td>
    <td width="33%" align="center">
      <a href="docs/09-实机演示与阶段成果总览.md#24-四季回廊--3d-拍空调入画--2d-四季汐跳台联调v1">
        <img src="docs/figures/showcase/season-ac-polaroid.jpg" alt="拍立得将 3D 空调拍成相纸飞入桌上的 2D 实时相片" />
      </a>
      <br />
      <strong>拍立得拍空调入画 · 跨维解锁</strong><br />
      <sub>取景闪光后空调相纸飞入 2D 实时画片，解锁四季即时切换</sub>
    </td>
    <td width="33%" align="center">
      <a href="docs/09-实机演示与阶段成果总览.md#24-四季回廊--3d-拍空调入画--2d-四季汐跳台联调v1">
        <img src="docs/figures/showcase/season-ac-spring.jpg" alt="2D 四季回廊春季花风弹跳与《汐》风铃连跳" />
      </a>
      <br />
      <strong>2D 四季快切 × 《汐》风铃跳台</strong><br />
      <sub>1–4 / R 瞬切春夏秋冬（花苞/融冰/秋风铃/冻河冻守卫）</sub>
    </td>
  </tr>
</table>

| 本地命令 | 用途 |
| :--- | :--- |
| `npm run dev` | 启动开发服务器：访问 `/demos/` 体验 4 份实机演示，访问 `/` 预览双画布主框架 |
| `npm run check` | 依次执行类型检查（`tsc --noEmit`）、22 项无头测试与生产构建，与 PR CI 一致 |
| `npm run preview` | 在本地预览 `dist/` 生产包（同步托管 `/demos/` 与 `/assets/models/`） |
| `npm test` | 运行 `src/` 下跨次元状态机、2D 物理与 3D 桌面锚点回归测试 |

---

## 核心创意：《试印版人生》× 相纸之间

> **主题关键词**：打印 · 样品 · 造物 · 故障（已于 [Discussion #5](https://github.com/azwosile/Isekai/discussions/5) 定稿）

爱做手办的原创少女**希尔薇娅（Sylvia，cos 魔法少女）**发明了一台能够将照片中的人物直接打印到现实的**「造物相机」**。某天她穿好魔法少女服装突发奇想，打算在手办工作台（午夜公寓的客厅巨型相片桌）前给自己打印一个同款纪念手办——按下快门的瞬间相机发生故障，错误地将她本人作为打印素材捕获吸入相纸，卷进了桌上用于参考的**绘本素材相片**（2D 异世界），只留下一份尚未完成的人物模型数据。

| 阶段 | 维度转换逻辑 |
| :--- | :--- |
| **3D → 2D** | 造物相机故障，错误地将希尔薇娅本人作为打印素材捕获入画；正面敲击受阻，经一次性「侧边半身跨缝」进入失控活化的 2D 绘本素材相片 |
| **2D → 3D Q 版** | 人物模型数据不完整，小型 3D 打印机只能进行缩小比例的试打印，在客厅巨型相片桌上打出 **15–20 cm Q 版试印样品** |
| **Q 版 → 2D** | Q 版身体只是临时样品，在桌面借推相片、调台灯与精选日用品修整素材后，靠相片边缘按 `E` 回到照片中继续修复模型 |
| **闯关目的** | 在 2D 侧以**《汐》式空中砍风铃接力跳台 + 1 种轻量机制守卫（失控校验废稿）**穿行素材画片，找回身体缺失的立体信息、补全 1:1 模型蓝图并为现实设备供电 |
| **最终回归** | 集齐完整蓝图并通电后，沿简化路线抵达房角**超大 3D 打印机**进行 **1:1 正式打印**恢复原身；打印机弹出收尾提示：**「打印完成，请为本次服务评分。」** |

全作收敛为 **2 个核心世界**（3D 现实房间 `reality_3d` 与绘本风 2D 素材画片 `world_2d`），3D 侧采用**两阶段合一**（开场等身第一人称 → 试印后第三人称 Q 版桌面纯解谜，无战斗），2D 侧采用**风铃接力跳台与轻量机制守卫融合**。

[![从立体房间跨入平面画片的开场机制示意](docs/figures/passage.svg)](docs/06-相纸之间-拍立得跨维方案.md)

[完整主线与机关设计](docs/01-游戏总策划案-GDD.md) · [开场跨缝分镜](docs/06-相纸之间-拍立得跨维方案.md) · [故事主题定稿 #5](https://github.com/azwosile/Isekai/discussions/5) · [跨维小谜题 #47](https://github.com/azwosile/Isekai/discussions/47) · [主线接入 #34](https://github.com/azwosile/Isekai/issues/34)

**当前进度**　双画布主框架（[#9](https://github.com/azwosile/Isekai/issues/9)）、跨次元共享状态机（[#10](https://github.com/azwosile/Isekai/issues/10)）、2D 首屏基线（[PR #38](https://github.com/azwosile/Isekai/pull/38)）、故事主题**《试印版人生》**（[#5](https://github.com/azwosile/Isekai/discussions/5)）以及上述 4 份可玩实机演示（含 3D 拍空调入画 ↔ 2D 四季联调）、`src/world2d/ginkgo-course.ts`、`src/world3d/tabletop-anchors.ts`、轻量化 Q 版模型 `sylvia-q-ep4-web.glb` 均已落地；正式玩法主循环将在 M1/M2 经 [#13](https://github.com/azwosile/Isekai/issues/13)、[#19](https://github.com/azwosile/Isekai/issues/19)、[#34](https://github.com/azwosile/Isekai/issues/34) 串联。**剩余 `TBD` 仅剩 2D 正式素材场景主题与数量（[#31](https://github.com/azwosile/Isekai/discussions/31)），以及从 [#36](https://github.com/azwosile/Isekai/discussions/36) / [#47](https://github.com/azwosile/Isekai/discussions/47) 中终选的 1–2 个 MVP 跨维日用品/纸面谜题**。

## 核心跨次元循环

```mermaid
flowchart LR
    A["3D 客厅巨型相片桌（造物相机试印故障 · 第一人称自拍）"] --> B["开场一次性演出 · 侧边半身跨缝入画"]
    B --> C["2D 绘本素材相片（空中砍风铃跳台 + 1 种轻量机制守卫）"]
    C -->|"数据不全 · 小型 3D 打印终端按 E"| D["3D 桌面工作台（第三人称 15-20cm Q 版试印样品）"]
    D -->|"靠桌面相片边缘按 E 回画片修模型"| C
    D -->|"推相片 / 调台灯 / 投日用品或桌面修改（3D 无战斗）"| C
    C -->|"找回立体信息 · 供电与 3D 迷你台阶蓝图"| D
    D -->|"带齐 1:1 蓝图抵达房角超大 3D 打印机"| E["1:1 正式打印恢复原身 · 请为本次服务评分"]
```

完整提案与 70h MVP 范围见 [游戏总策划案](docs/01-游戏总策划案-GDD.md) 与 [跨次元交互系统设计](docs/02-跨次元交互系统设计.md)。队友整理的 24 件日用品清单见 [Discussion #36](https://github.com/azwosile/Isekai/discussions/36)，纸面与桌面跨维小谜题候选（含 3D 橡皮擦擦草稿墙等）见 [Discussion #47](https://github.com/azwosile/Isekai/discussions/47)。

---

## 仓库目录结构

```text
.
├── src/
│   ├── main.ts                          # 双画布运行底座入口（L2 热点，#34 串行接入）
│   ├── bridge/                          # 维度调度与切维运行时（runtime.ts + 单测）
│   ├── shared/state/                    # 跨次元共享状态机与类型化事件总线（L2 契约）
│   ├── world2d/
│   │   ├── ginkgo-course.ts             # 2D《金叶回廊》确定性风铃连跳、留影守卫与怀表时停（+ 单测）
│   │   └── preview.ts                   # 2D 首屏横版适配器与只读预览接口（PR #38，+ 单测）
│   ├── world3d/
│   │   ├── tabletop-anchors.ts          # 客厅巨型相片桌 4.4×2.05m 阶段 B 锚点契约（+ 单测）
│   │   └── preview.ts                   # 3D 双画布预览适配器
│   └── ui/                              # 预览层样式与 HUD 预留
├── public/
│   ├── demos/                           # 实机演示中心（index.html）+ 4 份离线单页演示 + 缩略图
│   └── assets/models/                   # Web 级轻量化 Q 版希尔薇娅模型（sylvia-q-ep4-web.glb + 说明）
├── experiments/
│   └── modern-room/                     # 3D 午夜公寓与客厅巨型相片桌模块化 TS/GLSL 源码快照
├── examples/
│   └── amber-forest.html                # 早期 2D 横版首屏验证样例（PR #38）
└── docs/                                # 00–09 策划、交互、美术、架构、渲染与实机成果文档及图集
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
| [`AGENTS.md`](AGENTS.md) | 5 人多 Agent 并行开发契约、Lock Path 协议、实机资产入口与文档同步映射表 | 已就绪 |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | 70 小时协作流、Discussions→Issue→PR 规范与分级合并策略 | 已就绪 |
| [`docs/00-项目总览与70小时冲刺路线图.md`](docs/00-项目总览与70小时冲刺路线图.md) | 5 人分工角色、M0–M4 里程碑时间盒、风控与砍需求原则 | 主线已定型 / 持续更新 |
| [`docs/01-游戏总策划案-GDD.md`](docs/01-游戏总策划案-GDD.md) | 《试印版人生》故事背景、3D 两阶段巨型相片桌 + 2D 风铃跳台与轻量机制守卫主线 | 主题与主线已定型 / 2D 场景名 TBD |
| [`docs/02-跨次元交互系统设计.md`](docs/02-跨次元交互系统设计.md) | 开场跨缝 + 严格定点穿梭、双向机关 MVP、#36 日用品扩展池与共享状态契约 | 交互框架已定型 |
| [`docs/03-双世界探索与战斗解密设计.md`](docs/03-双世界探索与战斗解密设计.md) | 2D 风铃接力跳台与 1 种轻量机制守卫、3D 两阶段客厅巨型相片桌纯解谜规则 | 规则已定型 / 2D 主题 TBD |
| [`docs/04-二次元美术风格与主角设定.md`](docs/04-二次元美术风格与主角设定.md) | 希尔薇娅（cos 魔法少女）视觉锚点、轻量化 Q 版/等身 glTF 管线与 AudioHook | Q 版 Web GLB 已落地 |
| [`docs/05-HTML5技术架构与多引擎评估.md`](docs/05-HTML5技术架构与多引擎评估.md) | 引擎实测、双画布架构、适配器、glTF 接入与双阶段切维设计 | M0 已选型 |
| [`docs/06-相纸之间-拍立得跨维方案.md`](docs/06-相纸之间-拍立得跨维方案.md) | 开场拍立得分镜、一次性侧边半身跨缝规格、定点穿梭接线与回归清单 | 开场规格已锁定 · 待接入 |
| [`docs/07-AI接手手册-相纸之间渲染实现.md`](docs/07-AI接手手册-相纸之间渲染实现.md) | 下一 AI 的代码地图、分阶段渲染顺序、接缝接口、验收、性能和素材边界 | 接手执行手册 |
| [`docs/08-白潮回廊-3D异世界场景渲染.md`](docs/08-白潮回廊-3D异世界场景渲染.md) | 早期白潮绘本渲染参考、四套材质色板、树影、水面倒影、远景雾与移植验收 | 独立美术参考 · 可复现 |
| [`docs/09-实机演示与阶段成果总览.md`](docs/09-实机演示与阶段成果总览.md) | 3 份离线可玩实机演示清单、截图与键位、`ginkgo-course` / `tabletop-anchors` / `sylvia-q-ep4-web.glb` 规格与 M1/M2 接入路线 | M1 实机成果目录 |

---

## GitHub 协作入口

- **开放讨论与 TBD 决策**：[GitHub Discussions](https://github.com/azwosile/Isekai/discussions) — [故事主题定稿《试印版人生》#5](https://github.com/azwosile/Isekai/discussions/5)、[跨维小谜题候选 #47](https://github.com/azwosile/Isekai/discussions/47)、[24 件日用品清单 #36](https://github.com/azwosile/Isekai/discussions/36)、[2D 场景数量与地名 #31](https://github.com/azwosile/Isekai/discussions/31) 与 [实机演示合集 #46](https://github.com/azwosile/Isekai/discussions/46)。
- **任务单与策划单**：[GitHub Issues](https://github.com/azwosile/Isekai/issues) — 使用模板创建 Agent 开发工序单或策划提案。
- **70h 冲刺看板** · 在[开发流转看板](https://github.com/users/azwosile/projects/2/views/3)认领 `Ready` 任务，在[70h 看板](https://github.com/users/azwosile/projects/2/views/1)查看分工与依赖。
- **代码与文档评审**：[Pull Requests](https://github.com/azwosile/Isekai/pulls) — 所有改动通过 PR 合入 `main`。
