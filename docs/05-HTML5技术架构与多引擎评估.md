# 05 — HTML5 技术架构与多引擎评估

> **文档状态**：技术选型评估（M0 `TBD`） · **更新日期**：2026-12-17  
> **讨论入口**：请在 [GitHub Discussions](https://github.com/azwosile/Isekai/discussions) 对以下 HTML5 引擎组合与画布架构进行讨论与投票，计划在 **M0（前 8 小时内）** 确定最终方案。

## 1. 选型评估标准（面向 70 小时 Vibe Coding）

在 5 人 + 多 AI Agent 并行、70 小时工期约束下，引擎评估重点关注以下四项指标：
1. **AI Agent 熟悉度**：生态成熟、TypeScript 类型定义完善、常见 API 稳定，减少生成代码报错与返工。
2. **3D / 2D 解耦程度**：3D 与 2D 模块可在独立目录下并行开发与调试，互不阻塞。
3. **浏览器交付便利性**：基于 Vite + TypeScript 产出纯静态前端资源，打开浏览器即可运行。
4. **二次元风格实现成本**：3D 侧便于实现 Toon 材质/描边与 glTF/VRM 加载，2D 侧便于渲染精灵与平面机关。

---

## 2. HTML5 多引擎组合客观评估（TBD）

| 候选组合 | 3D 侧能力 | 2D 侧能力 | 优势 | 局限与风险 | 70h 推荐度 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **方案 A：Three.js + PixiJS** | Three.js（生态广泛、ToonMaterial 与 glTF 加载成熟、AI 代码生成准确度较高） | PixiJS（高性能 WebGL 2D 精灵、滤镜、粒子与镜头控制完善） | 3D 与 2D 均采用各自领域常用方案；目录可良好解耦；2D 视觉表现上限较高 | 需维护两套渲染上下文（按切换显隐两个 Canvas）；依赖体积大于原生 Canvas2D | **高（候选主推）** |
| **方案 B：Three.js + 原生 Canvas2D** | Three.js | 浏览器原生 `CanvasRenderingContext2D` | 依赖轻量、无 2D 引擎学习与版本兼容成本；AI 编写 Canvas2D 俯视角/横版逻辑较稳定，排错成本低 | 缺少现成高级 2D 滤镜与批量精灵管理（但 70h MVP 场景规模可满足） | **高（稳健备选）** |
| **方案 C：Three.js + Phaser 3** | Three.js | Phaser 3（内置 2D 物理、Tilemap、场景管理与动画状态机） | 若 2D 侧选用**横版平台跳跃**，Phaser 的 Arcade Physics 与 Tilemap 可减少底层物理开发量 | Phaser 生命周期与输入管理较重，与 Three.js 共享输入与事件总线时需做好焦点与暂停隔离 | **中（适合横版 2D）** |
| **方案 D：Babylon.js 一体化** | Babylon.js（内置 GUI、PBR/Toon 支持与 Inspector 调试器） | 可用 Babylon 正交相机 / GUI 或搭配 PixiJS | 内置调试工具与角色控制生态完整 | AI 生成熟练度与轻量化程度略逊于 Three.js；包体偏大，单引擎混写 3D/2D 易增加文件冲突风险 | **中低** |
| **方案 E：Three.js 单引擎（透视 3D + 正交 2D）** | Three.js 透视相机 | Three.js 正交相机 + 平面 Sprite/Mesh | 便于实现连续的 3D↔2D 镜头压缩过渡效果；仅维护单一 WebGL 上下文与资源管线 | 2D 开发者需熟悉 Three.js 坐标系与材质管理；若目录约束不严，3D/2D 代码易耦合 | **中（过渡效果较好）** |

> **选型参考建议（TBD）**：
> - 若 2D 侧选择 **俯视角（Top-Down）**：优先在 **方案 B（Three.js + Canvas2D）** 与 **方案 A（Three.js + PixiJS）** 中二选一。
> - 若 2D 侧选择 **横版跳跃（Side-Scroller）**：优先评估 **方案 C（Three.js + Phaser 3）** 或 **方案 A**。
> - 若团队希望验证“3D 画面直接压缩为 2D 平面”的单镜头过渡：可在 `spike/` 分支用 2 小时进行 **方案 E** 原型验证。

---

## 3. 画布架构对比：单画布叠加 vs 双画布切换

| 架构模式 | 实现方式 | 优势 | 局限与注意事项 |
| :--- | :--- | :--- | :--- |
| **双画布切换（Dual Canvas Toggle）** | 页面挂载 `#canvas-3d` 与 `#canvas-2d` 两个独立画布，由 `DimensionBridge` 控制显隐、`requestAnimationFrame` 启停与输入路由，中间叠加 CSS/Canvas 转场层 | 3D 与 2D 渲染上下文互不干扰，可使用不同引擎；非活跃维度暂停渲染节省开销；适合 5 人并行开发 | 无法在同一帧直接将 3D 几何体变形为 2D Sprite，需通过转场遮罩或扫描线动画衔接 |
| **单画布统一 WebGL（Single Canvas）** | 单一 Three.js WebGL 画布通过切换透视/正交相机或 FBO 渲染纹理呈现 2D 与 3D | 支持“3D 屏幕实时渲染 2D 画面”或连续几何压缩过渡 | 架构复杂度较高；WebGL 状态与资源生命周期耦合紧密，70h 内联调风险偏高 |

> **70h 默认建议（TBD）**：优先采用 **双画布切换 + 独立转场层**，以较低复杂度保障 5 人并行推进；若 M3 有余力，再考虑通过截帧纹理（Snapshot Texture）在 3D 屏幕中展示 2D 预览。

---

## 4. 面向 5 人 Vibe Coding 的推荐目录结构

引擎定案并初始化脚手架后，建议采用以下清晰边界的目录结构，与 `AGENTS.md` 中的 `Lock Path` 对应：

```text
isekai/
├── docs/                       # 策划、架构与路线图文档（本目录）
├── public/
│   └── assets/                 # 二次元模型、2D 精灵、贴图与 UI 素材（R4）
├── src/
│   ├── main.ts                 # 启动入口，仅负责装配 Bridge 与各维度（热点文件）
│   ├── shared/                 # 【契约层】零引擎依赖的纯 TypeScript 类型与接口（R3）
│   │   ├── dimensionState.ts   # DimensionState 单一事实源
│   │   ├── crossDimEvents.ts   # CrossDimEvent 类型与事件总线
│   │   ├── inputActions.ts     # 3D/2D 统一抽象输入映射
│   │   └── audioHook.ts        # 音频空壳钩子（暂缓制作）
│   ├── bridge/                 # 【桥接层】维度切换控制器、转场特效与生命周期调度（R3）
│   │   ├── dimensionBridge.ts
│   │   └── transitionVfx.ts
│   ├── world3d/                # 【3D 世界】独立目录，仅依赖 src/shared（R1）
│   │   ├── scene3d.ts
│   │   ├── heroineController.ts
│   │   └── interactables3d.ts
│   ├── world2d/                # 【2D 世界】独立目录，仅依赖 src/shared（R2）
│   │   ├── scene2d.ts
│   │   ├── player2d.ts
│   │   └── interactables2d.ts
│   ├── ui/                     # 【二次元 UI】HUD、跨次元背包、对话框、状态提示（R4）
│   └── levels/                 # 【关卡数据】序幕、2D/3D 场景配置与双向谜题映射表（R5）
└── tests/                      # 无头回归测试（验证 DimensionState 与双向事件闭环）
```

### 并行解耦基本约定
1. **单向依赖**：`world3d/` 与 `world2d/` **互相禁止 `import`**，两者均只依赖 `src/shared/` 和 `src/levels/` 的数据定义。
2. **统一生命周期接口**：3D 与 2D 世界各自实现 `DimensionAdapter` 接口（`mount` / `enter(state)` / `update(dt)` / `exit()` / `dispose()`），便于 `DimensionBridge` 统一调度。
3. **无头状态机优先**：核心跨次元状态流转（`src/shared/`）不依赖 DOM 或 WebGL，可在 Node 环境直接运行“开场意外 → 2D 遇阻 → 3D 打印机 → 双向解谜 → 返乡”的逻辑回归测试。
