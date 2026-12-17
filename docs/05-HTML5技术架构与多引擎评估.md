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

## 4. 目录与扩展方式

| 目录或入口 | 分工 |
| :--- | :--- |
| `src/main.ts` | 注册各世界的异步工厂，统一处理 RAF、键盘、窗口与可见性 |
| `src/bridge/runtime.ts` | `createStage` 管理画布、切换、视口和资源释放 |
| `src/world3d/`、`src/world2d/` | 两套独立适配器，按需加载各自的渲染库 |
| `src/shared/state/` | 共享状态、事件与无头回归测试（#10） |
| `src/ui/`、`src/audio/`、`src/levels/` | 界面、音频挂点和关卡数据 |
| `public/assets/` | 后续模型、贴图与精灵资源 |

### 接入新世界

1. 在对应模块实现 `Factory<S>`，接收独立的 canvas，返回 `DimensionAdapter<S>` 或其 Promise。DOM 和渲染资源由适配器持有。
2. 在入口注册工厂，如 `world_2d: async canvas => (await import('./world2d/preview.ts')).mount(canvas)`。后续换用 Phaser 时可直接替换这一项，由工厂管理其内部循环和输入。
3. `resize({width,height,dpr})` 传入 CSS 尺寸与像素比，`enter(state)` 读取快照，`update({dt,pointer})` 使用秒和归一化坐标。切出用 `exit()` 解除订阅，销毁用 `dispose()` 释放资源。
4. 两个世界各自维护场景对象，通过共享状态与事件通信。适配器测试与源码放在一起，执行 `npm test` 可在 Node 下验证加载、切换与释放。

## 5. 相纸预览与输入（M1 设计）

[相纸之间](06-相纸之间-拍立得跨维方案.md)在过缝时会同时看见两个画面。保持一个活动世界和一条更新循环，书房可用离屏 Canvas 2D 纹理展示相邻画片。预览不处理输入或计分。接缝两侧共享同一次姿态采样，控制器负责裁切。整个人通过后再由 `switchTo` 请求 `stage.activate`。

[#15](https://github.com/azwosile/Isekai/issues/15) 负责演出并输出接手姿态，[#16](https://github.com/azwosile/Isekai/issues/16) 负责切换和取消，[#34](https://github.com/azwosile/Isekai/issues/34) 在入口串行组装。当前 `src/main.ts` 的空格切维只用于框架预览。正式场景接收跳跃时应解除该快捷键，避免双重触发。首次跨缝、反向走、缩放窗口和撤销加载均需独立回归。
