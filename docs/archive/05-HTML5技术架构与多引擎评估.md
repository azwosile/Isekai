# 05 — HTML5 技术架构与多引擎评估

> **历史归档**：本文保留自开发过程，部分描述已被后续版本取代。当前现行说明请看 [docs/README.md](../README.md)。

> **M0 技术选型** · 2026-12-17（双阶段切维与资产接入补充：2026-12-18） · [Issue #8](https://github.com/azwosile/Isekai/issues/8) · [Discussion #2](https://github.com/azwosile/Isekai/discussions/2)
>
> **Three.js + Canvas 2D 双画布**。3D 与 2D 各自持有渲染上下文，桥接层调度当前世界。后续可按关卡需要引入 Phaser、PixiJS 等适配器。

## 1. 选型评估标准（面向 70 小时 Vibe Coding）

在 5 人 + 多 AI Agent 并行、70 小时工期约束下，引擎评估重点关注以下四项指标：
1. **AI Agent 熟悉度**：生态成熟、TypeScript 类型定义完善、常见 API 稳定，减少生成代码报错与返工。
2. **3D / 2D 解耦程度**：3D 与 2D 模块可在独立目录下并行开发与调试，互不阻塞。
3. **浏览器交付便利性**：基于 Vite + TypeScript 产出纯静态前端资源，打开浏览器即可运行。
4. **二次元风格实现成本**：3D 侧便于实现 Toon 材质/描边与 glTF（`.glb`）加载，2D 侧便于渲染绘本风精灵与平面机关。

---

## 2. HTML5 多引擎实测

[实验分支与复现步骤](https://github.com/azwosile/Isekai/tree/spike/8-engine-matrix/experiments/engines) · Windows / Chromium 149 / SwiftShader。各入口以 esbuild 0.28.2 独立压缩，3D 绘制立方体，2D 绘制色块。7 个入口均通过 TypeScript 调用检查和首帧像素检查。

| 引擎 | JS / gzip（KiB） | 类型 | 二次元表现与接入成本 |
| :--- | ---: | :--- | :--- |
| Three.js 0.187 | 524.0 / 131.1 | @types/three | 样例直接使用 MeshToonMaterial，原生支持 GLTFLoader，渲染循环交给桥接层 |
| Babylon.js 9.40 | 1519.6 / 358.4 | 内置 | 可定制着色器，需接入 Engine、场景与相机体系 |
| PlayCanvas 2.24 | 2056.6 / 532.1 | 内置 | 材质和光照按实体组件组织，适合组件化场景 |
| Canvas 2D | 0.19 / 0.16 | DOM | 浏览器原生绘制，适合绘本精灵与离屏相片纹理，碰撞由玩法层处理 |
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
| [index.html](../../index.html) → [开场主程序](../../src/demos/opening-chapter1/main.ts) | 开发服 `/` 进入主线。旧地址 `/opening.html` 保留查询参数和锚点，跳转至同一入口。 |
| [章节控制器](../../src/demos/opening-chapter1/next-chapter.ts) | 暂停开场主循环，依次载入第二关、第三关和终章。切换时移除上一关的 iframe，下一关就绪后再移交输入焦点。 |
| [sandbox.html](../../sandbox.html) → [src/main.ts](../../src/main.ts) | 自由联调。注册 `reality_3d` 与 `world_2d` 异步工厂，统一处理 RAF、键盘、窗口与可见性。 |
| `src/bridge/runtime.ts` | `createStage` 管理画布、切换、视口和资源释放 |
| `src/world3d/`、`src/world2d/` | 两套独立适配器，按需加载各自的渲染库与资产 |
| `src/shared/state/` | 共享状态、事件与无头回归测试（#10） |
| `src/ui/`、`src/shared/audio/`、`src/levels/` | HUD、配乐控制、前两关旁白与合成音效、关卡数据和交互 |
| `public/assets/` | 希尔薇娅原创等身与 Q 版 `.glb` 模型、2D 绘本精灵与场景贴图 |
| [public/assets/audio/bgm/](../../public/assets/audio/bgm/配乐表与署名.md) | 五首配乐的 MP3、曲目来源与署名 |

### 网页与离线版

网页依次加载 `level2.html`、`demos/boss2d-offline.html` 和 `demos/ending.html`。[Vite 配置](../../vite.config.ts)在开发和构建时原样提供第三关，保留其内嵌的打印与相机对决页面。

主页面通过 [story-music.ts](../../src/shared/audio/story-music.ts) 管理背景音乐，章节通过 `MusicHook` 同步静音、暂停与旁白状态。这样切换画布或进入相机对决时，同一首曲子可以继续播放。

按[终章构建说明](../../experiments/ending/README.md)安装该目录的依赖后，在仓库根目录执行 `npm run story`。脚本先重建第三关和终章，再由 [build-opening.mjs](../../scripts/build-opening.mjs) 将各章、旁白和配乐写入 `out/试印版人生-最终版.html`，同时更新[完整离线版](../../public/demos/opening-chapter1.html)。离线运行时通过 `srcdoc` 打开各章。详见[最终版配乐与验收](../05-配乐、构建与验收记录.md)。

### 接入世界与 `.glb` 资产

1. 正式主线只注册 `reality_3d`（午夜公寓与客厅巨型相片桌，开场第一人称 / 打印后第三人称 Q 版两阶段合一）与 `world_2d`（2D 异世界画片）；`DefaultWorld` 中的 `world_3d` 仅保留类型兼容，不破坏已有无头测试。
2. 在对应模块实现 `Factory<S>`，接收独立的 canvas，返回 `DimensionAdapter<S>` 或其 Promise。DOM 和渲染资源由适配器持有。
3. `resize({width,height,dpr})` 传入 CSS 尺寸与像素比，`enter(state)` 读取快照，`update({dt,pointer})` 使用秒和归一化坐标。切出用 `exit()` 解除订阅，销毁用 `dispose()` 释放资源。
4. 3D 侧通过 Three.js `GLTFLoader` 按需异步加载原创希尔薇娅等身与 Q 版 `.glb`；M1 先用轻量程序化占位体并行推进，切维取消时通过 `AbortSignal` 丢弃晚到的加载结果，不污染当前场景。

## 5. 双阶段切维、相片预览与输入（M1 设计）

主线运行时包含**两类切维路径**，均由同一 `createStage` + `DimensionStore` 驱动，始终只维持一个活动世界与一条主循环：

1. **开场一次性侧边半身跨缝（`medium: 'photo-seam'`）**：详见 [docs/06](06-相纸之间-拍立得跨维方案.md)。过缝期间 `reality_3d` 房间适配器使用离屏 Canvas 2D 纹理绘制相邻画片预览（预览只绘制，不驱动物理、输入或计分），单一控制器更新横向坐标与两侧裁切，整个人完全过缝后再发起一次 `switchTo('world_2d', 'photo-seam', ...)` 交接画布。
2. **日常严格定点穿梭（`medium: 'mini-printer'` / `'photo-enter'`）**：
   - 2D 侧走到小型 3D 打印终端按 `E`，提交 2D 安全点快照并发起 `switchTo('reality_3d', 'mini-printer', ...)`，切回 3D 客厅巨型相片桌由第三人称 15–20 cm Q 版手办接管操控；桌上的 2D 相片同样通过离屏 Canvas 2D 纹理反映最新通路与光照状态。
   - 3D 侧 Q 版手办走到巨型相片桌的相片边缘按 `E`，提交 3D 安全点快照并发起 `switchTo('world_2d', 'photo-enter', ...)`，回到 2D 上次安全点继续探险。

[#15](https://github.com/azwosile/Isekai/issues/15) 负责开场自拍连拍与探手演出，[#16](https://github.com/azwosile/Isekai/issues/16) 负责开场跨缝与日常定点穿梭控制器，[#34](https://github.com/azwosile/Isekai/issues/34) 在 `src/main.ts` 中联调两种画布。当前自由联调页用 `F9` 快捷切维，2D 玩法中空格用于跳跃。
