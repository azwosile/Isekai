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

> **当前阶段** · [M1 双世界竖切实机推进中](https://github.com/azwosile/Isekai/milestone/2) · **9 份可玩实机演示**（含四季回廊 v2 自拍入画 + 无二段跳、蓝光云图 2D→3D 打印过渡与 EP6 等身希尔薇娅四演示）、Q 版（`4.08 MB`）及等身双档 Web GLB（`4.79 / 2.39 MB`）已落地 · 5 人 70 小时多 AI Agent 协作<br>
> **技术路线** · Three.js + Canvas 2D · Vite + TypeScript · [多引擎评估](docs/05-HTML5技术架构与多引擎评估.md) · [选型讨论 #2](https://github.com/azwosile/Isekai/discussions/2) · [实机成果总览](docs/09-实机演示与阶段成果总览.md) · [离线包下载](https://github.com/azwosile/Isekai/releases)

## 实机成果与可玩演示

当前仓库已集成 **9 份零外链离线实机演示**、**演示总览入口**、对应 `experiments/` 工程源码与 **Q 版 / 等身双档 Web GLB 模型**。本地拉取后只需一步即可浏览全部演示：

```sh
npm ci
npm run dev
# 启动后访问 /demos/ 打开实机演示中心，或访问 / 预览双画布主框架
```

也可以直接双击以下单页文件离线运行（无需构建或联网），或在 [GitHub Releases](https://github.com/azwosile/Isekai/releases) 一键下载最新离线试玩包：[`public/demos/index.html`](public/demos/index.html) · [`season-ac-demo.html`](public/demos/season-ac-demo.html) · [`print-transition-demo.html`](public/demos/print-transition-demo.html) · [`ginkgo-atrium.html`](public/demos/ginkgo-atrium.html) · [`modern-room-explore.html`](public/demos/modern-room-explore.html) · [`sylvia-q-preview.html`](public/demos/sylvia-q-preview.html) · [`sylvia-full-studio.html`](public/demos/sylvia-full-studio.html) · [`sylvia-full-room.html`](public/demos/sylvia-full-room.html) · [`sylvia-full-whitetide.html`](public/demos/sylvia-full-whitetide.html) · [`sylvia-full-living-roam.html`](public/demos/sylvia-full-living-roam.html) · 详细参数与键位见 [09 · 实机演示与阶段成果总览](docs/09-实机演示与阶段成果总览.md)。

<table>
  <tr>
    <td width="33%" align="center">
      <a href="docs/09-实机演示与阶段成果总览.md#21-四季回廊--自拍入画--无二段跳--6-段四季汐v2">
        <img src="docs/figures/showcase/season-ac-selfie-vf.jpg" alt="四季回廊 v2 镜头前自拍入画取景框" />
      </a>
      <br />
      <strong>四季回廊 v2 · 拍立得自拍入画</strong><br />
      <sub>拍空调入画后站到镜头前自拍，<code>SELFIE · 01</code> 取景框锁定面部 · <a href="public/demos/season-ac-demo.html">离线包 (8.32 MB)</a></sub>
    </td>
    <td width="33%" align="center">
      <a href="docs/09-实机演示与阶段成果总览.md#21-四季回廊--自拍入画--无二段跳--6-段四季汐v2">
        <img src="docs/figures/showcase/season-ac-selfie-print.jpg" alt="快门闪光后人物消失并吐出真实帧缓冲 01 自拍相纸" />
      </a>
      <br />
      <strong>真实帧缓冲人像 · <code>01</code> 空相纸</strong><br />
      <sub>快门后人物从 3D 消失，真实人像相纸贴齐 2D 左缝并清空入画</sub>
    </td>
    <td width="33%" align="center">
      <a href="docs/09-实机演示与阶段成果总览.md#21-四季回廊--自拍入画--无二段跳--6-段四季汐v2">
        <img src="docs/figures/showcase/season-ac-combo.jpg" alt="四季回廊 v2 6 段四季快切与脆叶顺风连击" />
      </a>
      <br />
      <strong>6 段四季《汐》· 严格无二段跳</strong><br />
      <sub>精准单跳 + 1 次可充能空中冲刺 + 1–4 瞬切春夏秋冬（6/6 单测）</sub>
    </td>
  </tr>
  <tr>
    <td width="33%" align="center">
      <a href="docs/09-实机演示与阶段成果总览.md#22-相纸升维--蓝光云图-2d3d-打印过渡演示">
        <img src="docs/figures/showcase/print-tx-cloud-rise.jpg" alt="相纸升维 24% 蓝光云图虚影从相纸原地升起" />
      </a>
      <br />
      <strong>相纸升维 · 蓝光云图 2D→3D</strong><br />
      <sub>2D 庭院像素对齐原地升维，零硬切进入 3D 桌面 · <a href="public/demos/print-transition-demo.html">离线包 (8.60 MB)</a></sub>
    </td>
    <td width="33%" align="center">
      <a href="docs/09-实机演示与阶段成果总览.md#22-相纸升维--蓝光云图-2d3d-打印过渡演示">
        <img src="docs/figures/showcase/print-tx-closeup.jpg" alt="相纸升维 58% 扫描光环与 2800 粒点云特写" />
      </a>
      <br />
      <strong>五层蓝光特效 · 光环逐层实化</strong><br />
      <sub>双 pass 全息云图、~2,800 点云与轮廓扫描环，支持 0%–100% 绕看</sub>
    </td>
    <td width="33%" align="center">
      <a href="docs/09-实机演示与阶段成果总览.md#22-相纸升维--蓝光云图-2d3d-打印过渡演示">
        <img src="docs/figures/showcase/print-tx-complete.jpg" alt="相纸升维 100% 落桌成型并保留 2D 淡蓝锚影" />
      </a>
      <br />
      <strong>双档节奏落桌 · 可复用 print-fx</strong><br />
      <sub>首次 2.2s 赏析 / 后续 1.1s 快切，保留 2D 淡蓝锚影按 E 潜回</sub>
    </td>
  </tr>
  <tr>
    <td width="33%" align="center">
      <a href="docs/09-实机演示与阶段成果总览.md#23-2d金叶回廊-早期风铃借力连跳--轻量机制守卫pr-45">
        <img src="docs/figures/showcase/ginkgo-pogo.jpg" alt="2D 金叶回廊空中砍风铃连跳早期原型" />
      </a>
      <br />
      <strong>2D《金叶回廊》· 早期风铃原型</strong><br />
      <sub>《汐》式空中击铃接力跳台 + 留影守卫与怀表时停 · <a href="public/demos/ginkgo-atrium.html">离线包 (3.78 MB)</a></sub>
    </td>
    <td width="33%" align="center">
      <a href="docs/09-实机演示与阶段成果总览.md#24-3d-午夜公寓与客厅巨型相片桌阶段-a-第一人称">
        <img src="docs/figures/showcase/room-living-moon.jpg" alt="3D 午夜公寓与客厅巨型相片桌全景" />
      </a>
      <br />
      <strong>3D 午夜公寓 · 客厅巨型相片桌</strong><br />
      <sub>第一人称自由探索、卧室-客厅连通、4.4 × 2.05 m 橡木桌 · <a href="public/demos/modern-room-explore.html">离线包 (5.00 MB)</a></sub>
    </td>
    <td width="33%" align="center">
      <a href="docs/09-实机演示与阶段成果总览.md#25-q-版希尔薇娅-ep4--181-cm-桌面手办试装">
        <img src="docs/figures/showcase/sylvia-q-workbench.jpg" alt="Q 版希尔薇娅 18.1 cm 站立于白潮月蓝书桌" />
      </a>
      <br />
      <strong>Q 版希尔薇娅 · 18.1 cm 试装</strong><br />
      <sub>4.08 MB / 40 骨骼 / 18 弹簧骨 / 4 动作 · <a href="public/demos/sylvia-q-preview.html">离线包 (8.39 MB)</a></sub>
    </td>
  </tr>
  <tr>
    <td width="33%" align="center">
      <a href="docs/09-实机演示与阶段成果总览.md#29-等身希尔薇娅-ep6--全屋客厅漫游独立打包产物">
        <img src="docs/figures/showcase/sylvia-full-living-roam.jpg" alt="等身希尔薇娅 EP6 1.72m 在月蓝扩建客厅与巨型相片桌旁漫游" />
      </a>
      <br />
      <strong>等身希尔薇娅 · 全屋客厅漫游</strong><br />
      <sub>扩建客厅 + 巨型相片桌 + 64 相片检视 + 双档显存释放（独立打包待抽源码）· <a href="public/demos/sylvia-full-living-roam.html">离线包 (11.69 MB)</a></sub>
    </td>
    <td width="33%" align="center">
      <a href="docs/09-实机演示与阶段成果总览.md#29-等身希尔薇娅-ep6--全屋客厅漫游独立打包产物">
        <img src="docs/figures/showcase/sylvia-full-living-roam-desk.jpg" alt="等身希尔薇娅 EP6 一键切 18.1cm 站立于巨型相片桌迷你打印机旁" />
      </a>
      <br />
      <strong>全屋漫游 · 18.1 cm 巨桌微缩切换</strong><br />
      <sub>按 <code>T</code> 在 1.72 m 全屋与 18.1 cm 巨桌漫游间瞬切，支持 <code>G</code> 切 69k/136k 档位</sub>
    </td>
    <td width="33%" align="center">
      <a href="docs/09-实机演示与阶段成果总览.md#26-等身希尔薇娅-ep6--角色试光">
        <img src="docs/figures/showcase/sylvia-full-studio.jpg" alt="等身希尔薇娅 EP6 角色试光月蓝半身挥手与眨眼" />
      </a>
      <br />
      <strong>等身希尔薇娅 EP6 · 角色试光</strong><br />
      <sub>76 骨骼 / 13 形态键 + 视线 / Meshopt 双档 GLB · <a href="public/demos/sylvia-full-studio.html">离线包 (10.27 MB)</a></sub>
    </td>
  </tr>
  <tr>
    <td width="33%" align="center">
      <a href="docs/09-实机演示与阶段成果总览.md#27-等身希尔薇娅-ep6--早期公寓试装">
        <img src="docs/figures/showcase/sylvia-full-lifesize.jpg" alt="等身希尔薇娅 EP6 1.72m 站立于早期白潮单身公寓" />
      </a>
      <br />
      <strong>等身希尔薇娅 · 早期公寓试装</strong><br />
      <sub>早期卧室/书桌静态试光快照（不含客厅，全屋漫游见上方）· <a href="public/demos/sylvia-full-room.html">离线包 (14.66 MB)</a></sub>
    </td>
    <td width="33%" align="center">
      <a href="docs/09-实机演示与阶段成果总览.md#28-等身希尔薇娅-ep6--白潮回廊">
        <img src="docs/figures/showcase/sylvia-full-tide.jpg" alt="等身希尔薇娅 EP6 青瓷白潮回廊实时行走演示" />
      </a>
      <br />
      <strong>等身希尔薇娅 · 白潮回廊</strong><br />
      <sub>程序化步态、发带摆动与四套白潮色板 · <a href="public/demos/sylvia-full-whitetide.html">离线包 (10.33 MB)</a></sub>
    </td>
    <td width="33%" align="center">
      <a href="docs/09-实机演示与阶段成果总览.md#28-等身希尔薇娅-ep6--白潮回廊">
        <img src="docs/figures/showcase/sylvia-full-tide-moon.jpg" alt="等身希尔薇娅 EP6 月蓝白潮回廊夜景行走演示" />
      </a>
      <br />
      <strong>白潮回廊 · 月蓝夜景与共享投影</strong><br />
      <sub>18 根发带阻尼物理 + 共享阴影矩阵（独立美术参考 <code>docs/08</code>）</sub>
    </td>
  </tr>
</table>

| 本地命令 | 用途 |
| :--- | :--- |
| `npm run dev` | 启动开发服务器：访问 `/demos/` 体验 9 份实机演示，访问 `/` 预览双画布主框架 |
| `npm run check` | 依次执行类型检查（`tsc --noEmit`）、35 项无头测试与生产构建，与 PR CI 一致 |
| `npm run preview` | 在本地预览 `dist/` 生产包（同步托管 `/demos/` 与 `/assets/models/`） |
| `npm test` | 运行 `src/` 下跨次元状态机、2D 物理与 3D 桌面锚点回归测试 |

---

## 核心创意：《试印版人生》× 相纸之间

> **主题关键词**：打印 · 样品 · 造物 · 故障（已于 [Discussion #5](https://github.com/azwosile/Isekai/discussions/5) 定稿）

爱做手办的原创少女**希尔薇娅（Sylvia，cos 魔法少女）**发明了一台能够将照片中的人物直接打印到现实的**「造物相机」**。某天她穿好魔法少女服装突发奇想，打算在手办工作台（午夜公寓的客厅巨型相片桌）前给自己打印一个同款纪念手办——按下快门的瞬间相机发生故障，错误地将她本人作为打印素材捕获吸入相纸，卷进了桌上用于参考的**绘本素材相片**（2D 异世界），只留下一份尚未完成的人物模型数据。

| 阶段 | 维度转换逻辑 |
| :--- | :--- |
| **3D → 2D** | 沿用「拍什么，什么就进画片」拍立得规则：造物相机故障将希尔薇娅本人捕获入画（人物消失并吐出 `01` 自拍相纸），经一次性「侧边半身跨缝」进入失控活化的 2D 绘本素材相片 |
| **2D → 3D Q 版** | 模型数据不完整，小型 3D 打印机经**蓝光云图逐层打印过渡**（零硬切），在客厅巨型相片桌上打出 **15–20 cm Q 版试印样品** |
| **Q 版 → 2D** | Q 版身体只是临时样品，在桌面借推相片、调台灯与精选日用品修整素材后，靠相片边缘按 `E`（或自拍入画原型流程）回到照片中继续修复模型 |
| **闯关目的** | 在 2D 侧以**《汐》式空中砍风铃接力跳台（严格无二段跳：精准单跳 + 1 次可充能空中冲刺）+ 1 种轻量机制守卫（失控校验废稿）**穿行素材画片，找回身体缺失的立体信息、补全 1:1 模型蓝图并为现实设备供电 |
| **最终回归** | 集齐完整蓝图并通电后，沿简化路线抵达房角**超大 3D 打印机**进行 **1:1 正式打印**恢复原身；打印机弹出收尾提示：**「打印完成，请为本次服务评分。」** |

全作收敛为 **2 个核心世界**（3D 现实房间 `reality_3d` 与绘本风 2D 素材画片 `world_2d`），3D 侧采用**两阶段合一**（开场等身第一人称 → 试印后第三人称 Q 版桌面纯解谜，无战斗），2D 侧采用**风铃接力跳台与轻量机制守卫融合**。

[![从立体房间跨入平面画片的开场机制示意](docs/figures/passage.svg)](docs/06-相纸之间-拍立得跨维方案.md)

[完整主线与机关设计](docs/01-游戏总策划案-GDD.md) · [开场跨缝分镜](docs/06-相纸之间-拍立得跨维方案.md) · [故事主题定稿 #5](https://github.com/azwosile/Isekai/discussions/5) · [跨维小谜题 #47](https://github.com/azwosile/Isekai/discussions/47) · [主线接入 #34](https://github.com/azwosile/Isekai/issues/34)

**当前进度**　双画布主框架（[#9](https://github.com/azwosile/Isekai/issues/9)）、跨次元共享状态机（[#10](https://github.com/azwosile/Isekai/issues/10)）、2D 首屏基线（[PR #38](https://github.com/azwosile/Isekai/pull/38)）、故事主题**《试印版人生》**（[#5](https://github.com/azwosile/Isekai/discussions/5)）以及上述 **9 份可玩实机演示**（含四季回廊 v2 自拍入画 + 严格无二段跳 + 6 段四季原型、蓝光云图 2D→3D 打印过渡与 EP6 等身四演示）、`src/world2d/season-course.ts`、`src/world3d/print-fx.ts`、`src/world2d/ginkgo-course.ts`、`src/world3d/tabletop-anchors.ts`、`src/world3d/sylvia-full.ts`、轻量化 Q 版模型 `sylvia-q-ep4-web.glb` 与 EP6 等身双档模型 `sylvia-full-high/low.glb` 均已落地（**35/35 单测通过**）；正式玩法主循环将在 M1/M2 经 [#13](https://github.com/azwosile/Isekai/issues/13)、[#15](https://github.com/azwosile/Isekai/issues/15)、[#16](https://github.com/azwosile/Isekai/issues/16)、[#19](https://github.com/azwosile/Isekai/issues/19)、[#34](https://github.com/azwosile/Isekai/issues/34) 串联。**剩余 `TBD` 仅剩 2D 正式素材场景主题与数量（[#31](https://github.com/azwosile/Isekai/discussions/31)），以及从 [#36](https://github.com/azwosile/Isekai/discussions/36) / [#47](https://github.com/azwosile/Isekai/discussions/47) 中终选的 1–2 个 MVP 跨维日用品/纸面谜题**。

## 核心跨次元循环

```mermaid
flowchart LR
    A["3D 客厅巨型相片桌（造物相机自拍故障 · 拍什么进什么）"] --> B["01 相纸显影 · 侧边半身跨缝入画"]
    B --> C["2D 绘本素材相片（无二段跳风铃跳台 + 1 种轻量机制守卫）"]
    C -->|"小型 3D 打印终端按 E · 蓝光云图逐层打印"| D["3D 桌面工作台（第三人称 15-20cm Q 版试印样品）"]
    D -->|"靠桌面相片边缘按 E 回画片修模型"| C
    D -->|"推相片 / 调台灯 / 投日用品或拍空调切季原型（3D 无战斗）"| C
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
│   │   ├── season-course.ts             # 2D 六段四季《汐》确定性模块（无二段跳 + 1 次冲刺，+ 6 项单测）
│   │   ├── ginkgo-course.ts             # 2D《金叶回廊》早期风铃连跳、留影守卫与怀表时停（+ 5 项单测）
│   │   └── preview.ts                   # 2D 首屏横版适配器与只读预览接口（PR #38，+ 单测）
│   ├── world3d/
│   │   ├── print-fx.ts                  # 可复用 5 层蓝光云图 2D→3D 打印特效（仅依赖 three，+ 2 项单测）
│   │   ├── sylvia-full.ts               # EP6 等身希尔薇娅 Meshopt + 白潮 sRGB NPR 加载器（+ 5 项单测）
│   │   ├── tabletop-anchors.ts          # 客厅巨型相片桌 4.4×2.05m 阶段 B 锚点契约（+ 5 项单测）
│   │   └── preview.ts                   # 3D 双画布预览适配器
│   └── ui/                              # 预览层样式与 HUD 预留
├── public/
│   ├── demos/                           # 实机演示中心（index.html）+ 9 份离线单页演示 + 缩略图
│   └── assets/models/                   # Q 版 GLB（sylvia-q-ep4-web.glb）与等身 EP6 双档 GLB（sylvia-full-high/low.glb）
├── experiments/
│   ├── season-ac-demo/                  # 四季回廊 v2 完整 TS 源码、2D 图集与打包/巡检脚本
│   ├── print-transition-demo/           # 相纸升维 · 蓝光云图 2D→3D 打印过渡完整源码与脚本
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
| [`docs/04-二次元美术风格与主角设定.md`](docs/04-二次元美术风格与主角设定.md) | 希尔薇娅（cos 魔法少女）视觉锚点、轻量化 Q 版/等身 glTF 管线与 AudioHook | Q 版与等身双档 GLB 已落地 |
| [`docs/05-HTML5技术架构与多引擎评估.md`](docs/05-HTML5技术架构与多引擎评估.md) | 引擎实测、双画布架构、适配器、glTF 接入与双阶段切维设计 | M0 已选型 |
| [`docs/06-相纸之间-拍立得跨维方案.md`](docs/06-相纸之间-拍立得跨维方案.md) | 开场拍立得分镜、一次性侧边半身跨缝规格、定点穿梭接线与回归清单 | 开场规格已锁定 · 待接入 |
| [`docs/07-AI接手手册-相纸之间渲染实现.md`](docs/07-AI接手手册-相纸之间渲染实现.md) | 下一 AI 的代码地图、分阶段渲染顺序、接缝接口、验收、性能和素材边界 | 接手执行手册 |
| [`docs/08-白潮回廊-3D异世界场景渲染.md`](docs/08-白潮回廊-3D异世界场景渲染.md) | 早期白潮绘本渲染参考、四套材质色板、树影、水面倒影、远景雾与移植验收 | 独立美术参考 · 可复现 |
| [`docs/09-实机演示与阶段成果总览.md`](docs/09-实机演示与阶段成果总览.md) | 9 份离线可玩实机演示清单、截图与键位、`season-course` / `print-fx` / `ginkgo-course` / `tabletop-anchors` / `sylvia-full` / Q 版与等身双档 GLB 规格与 M1/M2 接入路线 | M1 实机成果目录 |

---

## GitHub 协作入口

- **开放讨论与 TBD 决策**：[GitHub Discussions](https://github.com/azwosile/Isekai/discussions) — [故事主题定稿《试印版人生》#5](https://github.com/azwosile/Isekai/discussions/5)、[跨维小谜题候选 #47](https://github.com/azwosile/Isekai/discussions/47)、[24 件日用品清单 #36](https://github.com/azwosile/Isekai/discussions/36)、[2D 场景数量与地名 #31](https://github.com/azwosile/Isekai/discussions/31)、[实机演示合集 #46](https://github.com/azwosile/Isekai/discussions/46) 与 [Show and tell 展示区](https://github.com/azwosile/Isekai/discussions/categories/show-and-tell)。
- **任务单与策划单**：[GitHub Issues](https://github.com/azwosile/Isekai/issues) — 使用模板创建 Agent 开发工序单或策划提案。
- **70h 冲刺看板** · 在[开发流转看板](https://github.com/users/azwosile/projects/2/views/3)认领 `Ready` 任务，在[70h 看板](https://github.com/users/azwosile/projects/2/views/1)查看分工与依赖。
- **代码与文档评审**：[Pull Requests](https://github.com/azwosile/Isekai/pulls) — 所有改动通过 PR 合入 `main`。
