<h1 align="center">Isekai</h1>

<p align="center"><strong>《试印版人生》· 3D 现实房间 ↔ 2D 异世界画片　·　HTML5 跨次元冒险游戏</strong></p>

<p align="center">
  <a href="public/demos/opening-chapter1.html">两关连玩 · 下载单文件</a> ·
  <a href="public/demos/opening-chapter1.html">两关连玩 · 下载单文件</a> ·
  <a href="public/demos/opening-chapter1.html">两关连玩 · 下载单文件</a> ·
  <a href="#主工程一体化实机入口">主工程实机</a> ·
  <a href="docs/09-实机演示与阶段成果总览.md">实机演示</a> ·
  <a href="docs/10-第二关跨次元交互设计.md">第二关设计</a> ·
  <a href="docs/01-游戏总策划案-GDD.md">游戏总策划案</a> ·
  <a href="docs/02-跨次元交互系统设计.md">跨次元交互</a> ·
  <a href="docs/04-二次元美术风格与主角设定.md">主角与美术</a> ·
  <a href="boss-preview.html">暗黑 Boss 预览</a> ·
  <a href="docs/12-素材归档与GitHub提交清单.md">素材提交清单</a> ·
  <a href="docs/06-相纸之间-拍立得跨维方案.md">开场跨缝分镜</a> ·
  <a href="docs/00-项目总览与70小时冲刺路线图.md">70 小时路线图</a> ·
  <a href="https://github.com/azwosile/Isekai/discussions/5">故事主题 #5</a> ·
  <a href="https://github.com/users/azwosile/projects/2/views/3">开发看板</a>
</p>

> **当前阶段** · [M1 双世界竖切实机推进中](https://github.com/azwosile/Isekai/milestone/2) · **一体化跨维主工程（`src/main.ts`）已源码直拼落地**（白潮午夜客厅 Q 版 56 骨 9 动作桌 ↔ EP6 等身真实步行/小跑漫游 ↔ 手绘 WebP 2D 四季回廊 ↔ 5 层蓝光云图逐层打印 + 三档双边 GPU 接触 AO、分部位 `aoMask` 与实时性能监控，**61/61 单测通过**）· 另有 **13 份零外链离线单页演示**与 Q 版（`4.29 MB`）/ 等身双档动作 Web GLB（`4.84 / 2.45 MB`）<br>
> **技术路线** · Three.js + Canvas 2D · Vite + TypeScript · [多引擎评估](docs/05-HTML5技术架构与多引擎评估.md) · [选型讨论 #2](https://github.com/azwosile/Isekai/discussions/2) · [实机成果总览](docs/09-实机演示与阶段成果总览.md) · [离线包下载](https://github.com/azwosile/Isekai/releases)

## Windows 独显启动

双击 [play-gpu.cmd](play-gpu.cmd)，按 1 玩前两章连玩版，按 2 进入独立第二章，按 3 进入第三章。独立第二章需先运行 `npm run demo:level2`。启动器为 Chrome 使用独立的本地配置目录 `%LOCALAPPDATA%\Isekai\ChromeGPU`，请求高性能显卡。实际使用的显卡取决于浏览器和系统。也可以直接打开原有 HTML。

## 两关连玩

下载 [opening-chapter1.html](public/demos/opening-chapter1.html) 后用支持 WebGL 2 的桌面浏览器打开，所有素材已内嵌。选择「开始第一关」从四季回廊出发，也可以选择「从序章开始」探索公寓，或用「直达衔接」从 6-2 终台开始。

抵达终台后按 **E** 试印。看到《风的刻度》标题后按 **Enter** 或点击「进入第二关」。遥控器和当前季节会随角色回到相片桌。第二关按 **H** 查看操作，按 **Esc** 暂停或返回标题。进度只在本次试玩期间保留。

## 两关连玩

下载 [opening-chapter1.html](public/demos/opening-chapter1.html) 后用支持 WebGL 2 的桌面浏览器打开，所有素材已内嵌。选择「开始第一关」从四季回廊出发，也可以选择「从序章开始」探索公寓，或用「直达衔接」从 6-2 终台开始。

抵达终台后按 **E** 试印。看到《风的刻度》标题后按 **Enter** 或点击「进入第二关」。遥控器和当前季节会随角色回到相片桌。第二关按 **H** 查看操作，按 **Esc** 暂停或返回标题。进度只在本次试玩期间保留。

## 两关连玩

下载 [opening-chapter1.html](public/demos/opening-chapter1.html) 后用支持 WebGL 2 的桌面浏览器打开，所有素材已内嵌。选择「开始第一关」从四季回廊出发，也可以选择「从序章开始」探索公寓，或用「直达衔接」从 6-2 终台开始。

抵达终台后按 **E** 试印。看到《风的刻度》标题后按 **Enter** 或点击「进入第二关」。遥控器和当前季节会随角色回到相片桌。第二关按 **H** 查看操作，按 **Esc** 暂停或返回标题。进度只在本次试玩期间保留。

## 主工程一体化实机入口

主工程入口 [`index.html`](index.html) / [`src/main.ts`](src/main.ts) 已由早期双画布占位底座升级为**源码级一体化跨维主工程**：在统一 `DimensionStore` 驱动下直拼白潮午夜客厅、18.1 cm Q 版希尔薇娅拍立得自拍入画、同客厅 `T` 键无缝切 EP6 1.72 m 等身漫游、真实手绘 WebP 2D 8 间单解四季回廊（6 章 8 间房）与 5 层蓝光云图逐层打印回桌。序章、《四季回廊》、第一次试印和《风的刻度》的连玩入口为 [`opening.html`](opening.html)（离线包 [`public/demos/opening-chapter1.html`](public/demos/opening-chapter1.html)）。

```sh
npm ci
npm run dev
# 启动后访问 http://localhost:5173/ 启动一体化跨维主工程
# 访问 http://localhost:5173/opening.html 体验两关连玩
# 运行 npm run demo:opening 生成可独立打开的 out/opening-chapter1.html
# 访问 http://localhost:5173/level2.html 试玩第二关「风的刻度」
# 访问 http://localhost:5173/selfie-demo.html 观看独立「自拍入画」镜头样片
# 访问 http://localhost:5173/boss-preview.html 查看暗黑希尔薇娅 Boss 材质与 2D 小人阶段
# 运行 npm run demo:level2 生成可双击打开的 out/level2.html
# 运行 npm run demo:selfie 生成可双击打开的 out/自拍入画-独立镜头样片.html
# 访问 http://localhost:5173/demos/ 浏览 13 份零外链离线演示画廊
```

<table>
  <tr>
    <td width="50%" align="center">
      <a href="docs/09-实机演示与阶段成果总览.md#零主工程一体化闭环实机总览srcmaints">
        <img src="docs/figures/showcase/main-whitetide-q-tabletop.jpg" alt="主工程白潮午夜客厅与 18.1cm Q 版希尔薇娅巨型相片桌首屏实机画面" />
      </a>
      <br />
      <strong>① 白潮客厅 · 18.1 cm Q 版桌面首屏</strong><br />
      <sub>64 相片橡木巨桌、实时手绘 2D 桌画、空调遥控器与 GPU 面板（实测 <code>77 FPS · 13.0 ms</code>，<code>12-tap AO · 2x MSAA</code>）</sub>
    </td>
    <td width="50%" align="center">
      <a href="docs/09-实机演示与阶段成果总览.md#零主工程一体化闭环实机总览srcmaints">
        <img src="docs/figures/showcase/main-ep6-living-roam.jpg" alt="主工程同客厅按 T 无缝切换 EP6 1.72m 等身希尔薇娅挥手漫游实机画面" />
      </a>
      <br />
      <strong>② 同客厅瞬切 · EP6 1.72 m 等身漫游</strong><br />
      <sub>按 <code>T</code> 切等身、<code>WASD / Shift</code> 真实步行（<code>1.27 m/s</code>）与小跑（<code>2.85 m/s</code>）、<code>E</code> 挥手、<code>B</code> 7 组表情、<code>G</code> 懒切 <code>69k ↔ 135k</code> 释显存</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="docs/09-实机演示与阶段成果总览.md#零主工程一体化闭环实机总览srcmaints">
        <img src="docs/figures/showcase/main-world2d-winter.jpg" alt="主工程自拍入画后进入手绘 WebP 2D 四季回廊冬景实机画面" />
      </a>
      <br />
      <strong>③ 手绘 WebP 2D 四季回廊 · 严格无二段跳</strong><br />
      <sub>拍立得 <code>SELFIE · 01</code> 自拍入画、<code>1–4 / R</code> 切季、单跳 + 1 次可充能空冲 + 挥斩下劈连携；进 2D 自动暂停 3D GPU 渲染</sub>
    </td>
    <td width="50%" align="center">
      <a href="docs/09-实机演示与阶段成果总览.md#零主工程一体化闭环实机总览srcmaints">
        <img src="docs/figures/showcase/main-print-fx-return.jpg" alt="主工程终点小型打印机触发 5 层蓝光云图逐层打印零硬切返回 3D 巨桌实机画面" />
      </a>
      <br />
      <strong>④ 5 层蓝光云图打印 · 零硬切回 3D 巨桌</strong><br />
      <sub>终点按 <code>E</code> 原地升维（首印 <code>2.2 s</code> / 后续 <code>1.1 s</code>），保留 2D 淡蓝锚影与季节状态，打印期自动门控 <code>F9</code></sub>
    </td>
  </tr>
</table>

### 主工程核心操控速查

| 场景 / 维度 | 按键 | 功能说明 |
| :--- | :--- | :--- |
| **3D 白潮客厅（Q 版桌）** | `WASD` + `Shift` / `Space` · 拖拽/滚轮 | 18.1 cm Q 版 56 骨 9 动作桌面漫游（走路 / `Shift` 跑步 / 起步 / 急停 / 左右转 / 轻跳）与镜头环视 |
| **3D 跨维流程 & 交互** | `E` | 按步骤依次拾取空调遥控器 → 拍墙面空调解锁四季 → 拍立得 `SELFIE · 01` 自拍入画 |
| **同客厅形态切换** | `T` | 在 **18.1 cm Q 版相片桌** 与 **1.72 m EP6 等身全屋漫游** 间无缝切换 |
| **3D EP6 等身漫游** | `WASD` + `Shift` · `E` · `B` · `G` | 全屋防穿墙真实步行（`1.27 m/s`）与 `Shift` 小跑（`2.85 m/s`，`Walk_Test / Run_Test` 同步相位零滑步）· `E` 挥手（`Wave`）· `B` 循环 7 组表情（13 形态键）· `G` 懒切 `69k ↔ 135k` Meshopt 模型并主动释放旧显存 |
| **2D 手绘四季回廊** | `A / D` · `Space` · `Shift` · `J` | 移动 · 精准单跳（严格无二段跳）· 1 次可充能空中冲刺 · 挥斩 / `↓ + J` 下劈借力 |
| **2D 四季与打印回归** | `1–4` / `R` · `Tab` · `B` · `E` | 瞬切 / 循环春夏秋冬 · `Tab` 切 `疾行 / 精控` · `B` 重试本段 · 终点按 `E` 触发蓝光云图打印回 3D |
| **GPU 画质 · 监控 · 切维** | `L` · `C` · `P` · `F9` | `L` 切三档 GPU 接触 AO（`0` 无 AO 抗锯齿直出 / `1` 半分辨率 5-tap 双边 AO / `2` 精控双边 AO，全档分部位 `aoMask` 防人物脏影）· `C` 切四套白潮光色 · `P` 开关实时 GPU 监控面板 · `F9` 快捷切维（打印/拍照期自动门控，`Space` 不触发切维） |

### 真实 D3D11 硬件 GPU 实测指标（`1280×720` · `vite preview`）

- **硬件显卡**：`ANGLE (Intel, Intel(R) Graphics (0x00007D67) Direct3D11 vs_5_0 ps_5_0, D3D11)`（WebGL2 真硬件加速，`isSoftware = false`）
- **实测帧率与渲染优化**：经 3D GPU 管线专项优化（分区 `roomSun` 着色器、静态 `2048²` + EP6 局部 `512²` 双层阴影、半分辨率 5-tap 双边上采样 AO、分部位 `aoMask` + `uAoEnabled` 门控与透明层 Alpha 保护、自适应分辨率稳帧），Intel 核显 `1080p@1.5x` 实窗实测由 `33.0 FPS` 跃升至 **`84.5 FPS`**（GPU 耗时直降 `61%–78%`）；`1280×720` Q 版首屏与 EP6 等身高清 `135k` 漫游稳定高帧流畅，进入 2D 后彻底暂停 3D GPU 渲染
- **工程质量门禁**：`npm run check` 全绿（严格 `tsc --noEmit` 零错误、**61/61** 无头单测全通过、Vite 生产构建成功）；全链路实机 `0` console/page/WebGL 报错

---

## 离线实机演示与独立试玩包（13 份）

除上方源码直拼的一体化主工程外，仓库同时保留 **13 份零外链离线单页实机演示**、**演示中心页**、对应 `experiments/` 工程源码与 **Q 版 / 等身双档动作 Web GLB 模型**，便于独立评审、回归对照或发给成员双击离线试玩：

可直接双击以下单页文件离线运行（无需构建或联网），或在 [GitHub Releases](https://github.com/azwosile/Isekai/releases) 一键下载最新离线试玩包：[`public/demos/index.html`](public/demos/index.html) · [`season-ac-demo.html`](public/demos/season-ac-demo.html) · [`print-transition-demo.html`](public/demos/print-transition-demo.html) · [`ginkgo-atrium.html`](public/demos/ginkgo-atrium.html) · [`modern-room-explore.html`](public/demos/modern-room-explore.html) · [`sylvia-q-preview.html`](public/demos/sylvia-q-preview.html) · [`sylvia-q-motion.html`](public/demos/sylvia-q-motion.html) · [`sylvia-full-studio.html`](public/demos/sylvia-full-studio.html) · [`sylvia-full-room.html`](public/demos/sylvia-full-room.html) · [`sylvia-full-whitetide.html`](public/demos/sylvia-full-whitetide.html) · [`sylvia-full-living-roam.html`](public/demos/sylvia-full-living-roam.html) · [`sylvia-full-motion.html`](public/demos/sylvia-full-motion.html) · [`sylvia-full-field.html`](public/demos/sylvia-full-field.html) · [`prism-petal-spirit-arena.html`](public/demos/prism-petal-spirit-arena.html) · 详细参数与键位见 [09 · 实机演示与阶段成果总览](docs/09-实机演示与阶段成果总览.md)。

<table>
  <tr>
    <td width="33%" align="center">
      <a href="docs/09-实机演示与阶段成果总览.md#21-四季回廊--自拍入画--无二段跳--6-段四季汐v2">
        <img src="docs/figures/showcase/season-ac-selfie-vf.jpg" alt="四季回廊 v2 镜头前自拍入画取景框" />
      </a>
      <br />
      <strong>四季回廊 · 旧 3D 空调实验原型</strong><br />
      <sub>历史 3D 空调入画实验对照页（2D 内核已同步至 8 间单解房；正式开场见 <code>opening.html</code>）· <a href="public/demos/season-ac-demo.html">离线包 (8.67 MB)</a></sub>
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
      <strong>8 间单屏单解房 · 严格无二段跳</strong><br />
      <sub>单跳 + 1 次可充能空冲 + 1–4 瞬切春夏秋冬 + 圆形门禁传送门（41/41 单测）</sub>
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
  <tr>
    <td width="33%" align="center">
      <a href="docs/09-实机演示与阶段成果总览.md#210-等身希尔薇娅-ep6--步态交互检查台">
        <img src="docs/figures/showcase/sylvia-full-motion-walk.jpg" alt="等身希尔薇娅 EP6 步态交互检查台步行 1.27 m/s 与地面标尺" />
      </a>
      <br />
      <strong>等身希尔薇娅 · 步态交互检查台</strong><br />
      <sub>正交四视角 / 慢放逐帧 / <code>135k·69k</code> 切换 · <a href="public/demos/sylvia-full-motion.html">离线包 (10.43 MB)</a></sub>
    </td>
    <td width="33%" align="center">
      <a href="docs/09-实机演示与阶段成果总览.md#210-等身希尔薇娅-ep6--步态交互检查台">
        <img src="docs/figures/showcase/sylvia-full-motion-run.jpg" alt="等身希尔薇娅 EP6 步态交互检查台小跑 2.85 m/s 双脚腾空相位" />
      </a>
      <br />
      <strong>步态检查 · 小跑 <code>2.85 m/s</code> 腾空校验</strong><br />
      <sub><code>Walk_Test</code>（24 帧）与 <code>Run_Test</code>（16 帧）步距锁相与 <code>legMask</code> 零穿模</sub>
    </td>
    <td width="33%" align="center">
      <a href="docs/09-实机演示与阶段成果总览.md#211-等身希尔薇娅-ep6--白潮回廊试走">
        <img src="docs/figures/showcase/sylvia-full-field.jpg" alt="等身希尔薇娅 EP6 在青瓷白潮回廊以 2.85 m/s 小跑试走实机画面" />
      </a>
      <br />
      <strong>等身希尔薇娅 · 白潮回廊试走</strong><br />
      <sub>8s 自动运镜 + <code>WASD / Shift</code> 小跑 + 触屏摇杆 · <a href="public/demos/sylvia-full-field.html">离线包 (10.50 MB)</a></sub>
    </td>
  </tr>
  <tr>
    <td width="33%" align="center">
      <a href="docs/09-实机演示与阶段成果总览.md#212-q-版希尔薇娅-56-骨-9-动作库">
        <img src="docs/figures/showcase/sylvia-q-motion.jpg" alt="Q 版希尔薇娅 56 骨 9 动作离线演示台：跑步步态展示" />
      </a>
      <br />
      <strong>Q 版希尔薇娅 · 56 骨 9 动作库</strong><br />
      <sub>待机/走/跑/起步/急停/左右转/跳跃/交互 · <a href="public/demos/sylvia-q-motion.html">离线包 (3.92 MB)</a></sub>
    </td>
    <td width="33%" align="center">
      <a href="docs/09-实机演示与阶段成果总览.md#212-q-版希尔薇娅-56-骨-9-动作库">
        <img src="docs/figures/showcase/sylvia-q-motion-interact.jpg" alt="Q 版希尔薇娅 56 骨 9 动作离线演示台：交互招手姿态" />
      </a>
      <br />
      <strong>Q 版细化绑定 · 轻量 WebP GLB</strong><br />
      <sub><code>4.29 MB</code> / 56 骨含 8 扭转骨 + 8 IK 骨 / <code>103,529</code> tris 免解码器</sub>
    </td>
    <td width="33%" align="center">
      <a href="public/demos/index.html">
        <img src="docs/figures/showcase/main-whitetide-q-tabletop.jpg" alt="白潮客厅主工程 Q 版 56 骨桌面互动入口" />
      </a>
      <br />
      <strong>13 份离线演示中心画廊</strong><br />
      <sub>统一检索与双击离线试玩入口 · <a href="public/demos/index.html">打开画廊</a></sub>
    </td>
  </tr>
</table>

| 本地命令 | 用途 |
| :--- | :--- |
| `npm run dev` | 启动开发服务器：访问 `/` 启动**一体化跨维主工程**，访问 `/demos/` 浏览 13 份独立离线包 |
| `npm run check` | 依次执行严格类型检查（`tsc --noEmit`）、**无头回归测试**与生产构建，与 PR CI 一致 |
| `npm run preview` | 在本地预览 `dist/` 生产包（同步托管 `/` 主工程、`/demos/` 与 `/assets/`） |
| `npm test` | 运行 `src/` 下跨次元状态机、主工程桥接集成、GPU AO、2D 物理与 3D 桌面/模型回归测试（**61/61**） |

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

**当前进度**　双画布主框架（[#9](https://github.com/azwosile/Isekai/issues/9)）、跨次元共享状态机（[#10](https://github.com/azwosile/Isekai/issues/10)）、2D 首屏基线（[PR #38](https://github.com/azwosile/Isekai/pull/38)）、故事主题**《试印版人生》**（[#5](https://github.com/azwosile/Isekai/discussions/5)）、**13 份零外链离线实机演示**，以及 **一体化跨维主工程（`src/main.ts`，[#34](https://github.com/azwosile/Isekai/issues/34)）**均已落地——主工程以源码级直拼整合了白潮午夜客厅、18.1 cm Q 版 56 骨 9 动作桌面自拍入画、同客厅 EP6 真实步行（`1.27 m/s`）/ `Shift` 小跑（`2.85 m/s`）等身漫游、手绘 WebP 2D 六段四季回廊、5 层蓝光云图打印与三档双边 GPU 接触 AO / 分部位 `aoMask`（**61/61 单测通过**），配合轻量化 Q 版模型 `sylvia-q-ep4-web.glb`（`4.29 MB`）与 EP6 等身双档动作模型 `sylvia-full-high/low.glb`。后续 M1/M2 将继续经 [#13](https://github.com/azwosile/Isekai/issues/13)（阶段 A 第一人称开场）、[#15](https://github.com/azwosile/Isekai/issues/15)（开场自拍连拍与落叶越界）、[#16](https://github.com/azwosile/Isekai/issues/16)（一次性侧边半身跨缝）、[#17](https://github.com/azwosile/Isekai/issues/17)/[#18](https://github.com/azwosile/Isekai/issues/18)（推相片/调台灯/日用品双向解谜与 1:1 房角超大打印机）与 [#19](https://github.com/azwosile/Isekai/issues/19) 完善正式剧情关卡。**剩余 `TBD` 仅剩 2D 正式素材场景主题与数量（[#31](https://github.com/azwosile/Isekai/discussions/31)），以及从 [#36](https://github.com/azwosile/Isekai/discussions/36) / [#47](https://github.com/azwosile/Isekai/discussions/47) 中终选的 1–2 个 MVP 跨维日用品/纸面谜题**。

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
├── index.html                           # 一体化跨维主工程页面（单行 HUD、GPU 面板、拍立得取景框与 13 份演示入口）
├── src/
│   ├── main.ts                          # 一体化跨维主工程入口（L2 热点：单 RAF 驱动、3D↔2D 调度、键位与调试 API）
│   ├── bridge/
│   │   ├── runtime.ts                   # 双画布维度生命周期调度器（+ 3 项单测）
│   │   └── integration.ts               # 主工程共享状态映射、打印时长双档、形态/档位持久化与异常回滚（+ 4 项单测）
│   ├── shared/
│   │   ├── state/                       # 跨次元共享状态机与类型化事件总线（L2 契约，+ 8 项单测）
│   │   └── audio/sound-kit.ts           # 四季回廊与蓝光打印 Web Audio 合成音效套件
│   ├── world2d/
│   │   ├── season-stage.ts              # 手绘 WebP 2D 四季回廊主工程适配器（实时喂图给 3D 巨桌相片）
│   │   ├── season-course.ts             # 2D 6 章 8 间单解四季《汐》确定性模块（严格无二段跳 + 1 次冲刺 + 兼容守卫，+ 41 项单测）
│   │   ├── season-room-blueprint.ts     # 8 间单屏单解房蓝图与门禁结构定义
│   │   ├── season-rooms/                # 6 章 8 间房脚本（ch1–ch6）与真实输入求解器（solutions-ch12/34/56）
│   │   ├── ginkgo-course.ts             # 2D《金叶回廊》早期风铃连跳、留影守卫与怀表时停（+ 5 项单测）
│   │   └── preview.ts                   # 2D 首屏横版适配器与只读预览接口（PR #38，+ 2 项单测）
│   ├── world3d/
│   │   ├── whitetide-stage.ts           # 3D 白潮午夜客厅主舞台（64 相片巨桌、Q 版自拍入画、蓝光打印与 T 切 EP6 等身）
│   │   ├── ep6-actor.ts                 # EP6 1.72 m 等身动作混合控制器（Walk/Run 步距锁相、Wave 叠合、弹簧骨、7 组表情、G 懒切）
│   │   ├── gpu-ao.ts                    # WebGL2 硬件显卡检测、自适应稳帧、三档双边 AO 与 Alpha 保护预设（+ 4 项单测）
│   │   ├── print-fx.ts                  # 可复用 5 层蓝光云图 2D→3D 打印特效与 Q 版 aoMask 材质（仅依赖 three，+ 5 项单测）
│   │   ├── sylvia-q.ts                  # Q 版 56 骨 9 动作规格、弹簧骨掩码与桌面运动状态机（+ 4 项单测）
│   │   ├── sylvia-full.ts               # EP6 等身希尔薇娅 Meshopt + 白潮 sRGB NPR（含 aoMask）加载器（+ 7 项单测）
│   │   ├── tabletop-anchors.ts          # 客厅巨型相片桌 4.4×2.05m 阶段 B 锚点契约（+ 5 项单测）
│   │   └── preview.ts                   # 早期 3D 预览适配器保留模块
│   └── ui/
│       ├── app.css                      # 主工程玻璃拟态 HUD、GPU 监控面板与拍立得取景框样式
│       └── preview.css                  # 早期双画布预览样式保留
├── public/
│   ├── demos/                           # 实机演示中心（index.html）+ 13 份零外链离线单页演示 + 缩略图
│   └── assets/
│       ├── models/                      # Q 版 GLB（sylvia-q-ep4-web.glb）与等身 EP6 双档 GLB（sylvia-full-high/low.glb）
│       ├── room/                        # 白潮客厅运行时网格与配光资产（surfaces.bin.gz / surfaces.json / palettes.json）
│       └── world2d/                     # 手绘图集、背景层、暗黑希尔薇娅图集（含 README）
├── experiments/
│   ├── season-ac-demo/                  # 四季回廊 v2 完整 TS 源码、2D 渲染器与打包/巡检脚本
│   ├── print-transition-demo/           # 相纸升维 · 蓝光云图 2D→3D 打印过渡完整源码与脚本
│   └── modern-room/                     # 3D 午夜公寓与客厅巨型相片桌模块化 TS/GLSL 源码
├── boss-preview.html                    # 暗黑希尔薇娅 3D 材质 / 2D 小人阶段预览
├── examples/
│   └── amber-forest.html                # 早期 2D 横版首屏验证样例（PR #38）
└── docs/                                # 00–09 策划、交互、美术、架构、渲染与实机成果文档及图集
```

---

## 70 小时 · 5 人协作流程

| [M0 · 定型](https://github.com/azwosile/Isekai/milestone/1) | [M1 · 双世界竖切](https://github.com/azwosile/Isekai/milestone/2) | [M2 · 双向联调](https://github.com/azwosile/Isekai/milestone/3) | [M3 · 关卡与表现](https://github.com/azwosile/Isekai/milestone/4) | [M4 · 封版交付](https://github.com/azwosile/Isekai/milestone/5) |
| :---: | :---: | :---: | :---: | :---: |
| 0–8h · 主线定型 | **8–28h · 推进中（主工程已闭环）** | 28–50h · 待串联 | 50–64h · 待打磨 | 64–70h · 待封版 |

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
| [`AGENTS.md`](AGENTS.md) | 5 人多 Agent 并行开发契约、Lock Path 协议、一体化主工程模块映射与文档同步表 | 已更新（主工程口径） |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | 70 小时协作流、Discussions→Issue→PR 规范与分级合并策略 | 已就绪 |
| [`docs/00-项目总览与70小时冲刺路线图.md`](docs/00-项目总览与70小时冲刺路线图.md) | 5 人分工角色、M0–M4 里程碑时间盒、最新进度快照与砍需求原则 | 主线已定型 / 进度已同步 |
| [`docs/01-游戏总策划案-GDD.md`](docs/01-游戏总策划案-GDD.md) | 《试印版人生》故事背景、3D 两阶段巨型相片桌 + 2D 风铃跳台与轻量机制守卫主线 | 主题与主线已定型 / 2D 场景名 TBD |
| [`docs/02-跨次元交互系统设计.md`](docs/02-跨次元交互系统设计.md) | 开场跨缝 + 严格定点穿梭、双向机关 MVP、#36 日用品扩展池与共享状态契约 | 交互框架已定型 |
| [`docs/03-双世界探索与战斗解密设计.md`](docs/03-双世界探索与战斗解密设计.md) | 2D 风铃接力跳台与 1 种轻量机制守卫、3D 两阶段客厅巨型相片桌纯解谜规则 | 规则已定型 / 2D 主题 TBD |
| [`docs/04-二次元美术风格与主角设定.md`](docs/04-二次元美术风格与主角设定.md) | 希尔薇娅（cos 魔法少女）视觉锚点、轻量化 Q 版/等身 glTF 管线与 AudioHook | Q 版与等身双档 GLB 已落地 |
| [`docs/05-HTML5技术架构与多引擎评估.md`](docs/05-HTML5技术架构与多引擎评估.md) | 引擎实测、双画布架构、适配器、glTF 接入与双阶段切维设计 | M0 已选型 |
| [`docs/06-相纸之间-拍立得跨维方案.md`](docs/06-相纸之间-拍立得跨维方案.md) | 开场拍立得分镜、一次性侧边半身跨缝规格、定点穿梭接线与回归清单 | 开场规格已锁定 · 待接入 |
| [`docs/07-AI接手手册-相纸之间渲染实现.md`](docs/07-AI接手手册-相纸之间渲染实现.md) | 下一 AI 的代码地图、分阶段渲染顺序、接缝接口、验收、性能和素材边界 | 接手执行手册 |
| [`docs/08-白潮回廊-3D异世界场景渲染.md`](docs/08-白潮回廊-3D异世界场景渲染.md) | 早期白潮绘本渲染参考、四套材质色板、树影、水面倒影、远景雾与移植验收 | 独立美术参考 · 可复现 |
| [`docs/09-实机演示与阶段成果总览.md`](docs/09-实机演示与阶段成果总览.md) | 一体化主工程实机总览（4 图 + GPU 优化/视觉修复实测）+ 13 份离线演示清单 + 主线复用模块与 M1/M2 接入路线 | 已升级（主工程 + 13 演示） |
| [`docs/10-四季回廊垂直层次重排设计.md`](docs/10-四季回廊垂直层次重排设计.md) | 第一关《四季回廊》8 间单屏垂直攀登单解房、圆形门禁传送门与反绕过验收记录 | 已落地（41 项单测） |
| [`docs/10-第二关跨次元交互设计.md`](docs/10-第二关跨次元交互设计.md) | 第二关「风的刻度」跨次元交互、墙面磁铁与碎铃回溯设计 | 已实现 |
| [`docs/11-暗黑希尔薇娅Boss渲染预览.md`](docs/11-暗黑希尔薇娅Boss渲染预览.md) | 复用等身 GLB 的暗黑材质参数、2D 图集色板与四阶段 Boss 预览说明 | 渲染方向样片 |
| [`docs/12-素材归档与GitHub提交清单.md`](docs/12-素材归档与GitHub提交清单.md) | 演示入口、运行时资产分区、生成脚本与提交前检查 | 仓库整编清单 |
| [`docs/13-第二关交付清单.md`](docs/13-第二关交付清单.md) | 第二关「风的刻度」试玩入口、源码范围、素材边界与验证命令 | 含通关回归清单 |

---

## GitHub 协作入口

- **开放讨论与 TBD 决策**：[GitHub Discussions](https://github.com/azwosile/Isekai/discussions) — [故事主题定稿《试印版人生》#5](https://github.com/azwosile/Isekai/discussions/5)、[跨维小谜题候选 #47](https://github.com/azwosile/Isekai/discussions/47)、[24 件日用品清单 #36](https://github.com/azwosile/Isekai/discussions/36)、[2D 场景数量与地名 #31](https://github.com/azwosile/Isekai/discussions/31)、[实机演示合集 #46](https://github.com/azwosile/Isekai/discussions/46) 与 [Show and tell 展示区](https://github.com/azwosile/Isekai/discussions/categories/show-and-tell)。
- **任务单与策划单**：[GitHub Issues](https://github.com/azwosile/Isekai/issues) — 使用模板创建 Agent 开发工序单或策划提案。
- **70h 冲刺看板** · 在[开发流转看板](https://github.com/users/azwosile/projects/2/views/3)认领 `Ready` 任务，在[70h 看板](https://github.com/users/azwosile/projects/2/views/1)查看分工与依赖。
- **代码与文档评审**：[Pull Requests](https://github.com/azwosile/Isekai/pulls) — 所有改动通过 PR 合入 `main`。
