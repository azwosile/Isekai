# 05 — HTML5 技术架构与多引擎评估

> **M0 技术选型** · 2026-12-17 · [Issue #8](https://github.com/azwosile/Isekai/issues/8) · [Discussion #2](https://github.com/azwosile/Isekai/discussions/2)
>
> **Three.js + Canvas 2D 双画布**。3D 与 2D 各自持有渲染上下文，桥接层调度当前世界。后续可按关卡需要引入 Phaser、PixiJS 等适配器。

## 1. 选型评估标准（面向 70 小时 Vibe Coding）

在 5 人 + 多 AI Agent 并行、70 小时工期约束下，引擎评估重点关注以下四项指标：
1. **AI Agent 熟悉度**：生态成熟、TypeScript 类型定义完善、常见 API 稳定，减少生成代码报错与返工。
2. **3D / 2D 解耦程度**：3D 与 2D 模块可在独立目录下并行开发与调试，互不阻塞。
3. **浏览器交付便利性**：基于 Vite + TypeScript 产出纯静态前端资源，打开浏览器即可运行。
4. **二次元风格实现成本**：3D 侧便于实现 Toon 材质/描边与 glTF/VRM 加载，2D 侧便于渲染精灵与平面机关。

---

## 2. HTML5 多引擎实测

[实验分支与复现步骤](https://github.com/azwosile/Isekai/tree/spike/8-engine-matrix/experiments/engines) · Windows / Chromium 149 / SwiftShader。各入口以 esbuild 0.28.2 独立压缩，3D 绘制立方体，2D 绘制色块。7 个入口均通过 TypeScript 调用检查和首帧像素检查。

| 引擎 | JS / gzip（KiB） | 类型 | 二次元表现与接入成本 |
| :--- | ---: | :--- | :--- |
| Three.js 0.187 | 524.0 / 131.1 | @types/three | 样例直接使用 MeshToonMaterial，渲染循环交给桥接层 |
| Babylon.js 9.40 | 1519.6 / 358.4 | 内置 | 可定制着色器，需接入 Engine、场景与相机体系 |
| PlayCanvas 2.24 | 2056.6 / 532.1 | 内置 | 材质和光照按实体组件组织，适合组件化场景 |
| Canvas 2D | 0.19 / 0.16 | DOM | 浏览器原生绘制，适合像素图和小地图，碰撞由玩法层处理 |
| PixiJS 8.23 | 532.1 / 154.8 | 内置 | 精灵和滤镜可复用，接入时由桥接层驱动渲染 |
| Phaser 3.90 | 1181.6 / 325.2 | 内置 | 适合 Tilemap 与平台跳跃，需协调游戏循环和输入 |
| Konva 10.14 | 189.2 / 58.6 | 内置 | 图层与矢量交互方便，实际场景需计入额外图层画布 |

## 3. 画布切换与输入移交

每组切换 70 次，前 10 次预热。耗时覆盖画布显隐、焦点交接与绘制命令提交。JS 堆取 GC 后采样值，GPU 显存与呈现延迟另计。5 组都通过 70 次焦点与合成键盘事件检查，画布从 640 × 360 调整至 800 × 450。

| Three.js 搭配方案 | 中位 / P95（ms） | JS 堆（MiB） |
| :--- | ---: | ---: |
| 同画布正交相机 | 0.2 / 0.3 | 2.13 |
| **双画布 · Canvas 2D** | **0.3 / 0.6** | **2.12** |
| 双画布 · PixiJS | 0.3 / 0.6 | 3.61 |
| 双画布 · Phaser | 0.3 / 0.5 | 5.14 |
| 双画布 · Konva | 0.4 / 0.5 | 2.62 |

单画布在样例中的提交开销最低。双画布配合 Canvas 2D，2D 组可以独立开发，3D 组保留 WebGL 上下文，起步只需一套外部渲染库。若后续明确需要瓦片物理或大量精灵，可替换 2D 工厂，在相同关卡下复测。

- 首次进入时创建适配器，切换时保留已创建的画布。统一帧循环只更新当前世界，页面隐藏时暂停。
- 切换时挂起旧世界、释放按键、交接焦点并恢复目标世界。容器尺寸变化时同步像素比、相机宽高比与 2D 坐标系。
- HUD 共用 DOM 层。输入按活动世界派发，跨维状态由独立 TypeScript 模块维护。

---

## 4. 面向 5 人 Vibe Coding 的推荐目录结构

各模块按以下目录分工，与 `AGENTS.md` 中的 `Lock Path` 对应：

```text
isekai/
├── docs/                       # 策划、架构与路线图文档（本目录）
├── public/
│   └── assets/                 # 二次元模型、2D 精灵、贴图与 UI 素材（R4）
├── src/
│   ├── main.ts                 # 启动入口，仅负责装配 Bridge 与各维度（热点文件）
│   ├── shared/                 # 【契约层】零引擎依赖的纯 TypeScript 类型与接口（R3）
│   │   ├── state/              # DimensionState、事件类型与总线（#10）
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
