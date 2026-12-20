# 暗黑希尔薇娅 Boss 渲染预览

> **历史归档**：本文保留自开发过程，部分描述已被后续版本取代。当前现行说明请看 [docs/README.md](../README.md)。

> **状态**：材质与构图样片 · **入口**：[`boss-preview.html`](../../boss-preview.html) · **不重新建模**

## 目标

本阶段沿用现有希尔薇娅高模 GLB、76 骨骼和 NPR 材质，只增加材质参数与 2D 图集色板，不重新建模。

## 预览入口

开发服务器启动后打开 `/boss-preview.html`，主工程首页也有“暗黑希尔薇娅 · Boss 预览”入口。

预览页同步展示两条制作链路：

- 3D 等身阶段使用 `src/world3d/sylvia-full.ts` 的 `bossDark`、`bossReveal`、`bossGlitch` 和 `bossTime` uniform。基础亮度保留暗黑氛围，同时增加紫蓝环境补光。Eye 材质沿用原始 GLB 建模、UV 和眼睛纹理，通过保留细节的通道重映射明显偏向紫红 Boss 色彩，不做纯色替换或自发光。
- 2D 阶段使用 `public/assets/world2d/mini-dark-sylvia.png`，保留原来的 4×3 动作分帧与绿幕抠像流程。角色主体改为低亮度星紫、冷青、蓝紫和暗金组合，脸部眼睛保留原始精灵图的眼色。

## 四个阶段

| 阶段 | 3D 材质方向 | 2D 小人方向 |
| --- | --- | --- |
| 镜像模仿 | 黑曜紫覆盖、低强度洋红故障 | 暗紫服装、洋红发光边 |
| 维度封锁 | 全暗覆盖、红紫轮廓光 | 阴影姿态、压低环境光 |
| 台灯显形 | 暗色保留、暖金边缘显形 | 暖金魔法环与法杖 |
| 破屏入桌 | 强故障脉冲、放大轮廓 | 更强洋红脉冲与动作帧 |

## 调整点

材质改动集中在 shader 的颜色混合、环境补光和边缘光，不改变骨骼、动画或网格。2D 资源由现有小人图集重着色生成，绿色背景仍交给运行时 chroma key 处理。预览页还带有矢量 fallback，资源加载较慢时仍能观察暗黑魔法少女的构图与配色。图集裁切改为按真实帧宽高居中缩放，并避免每帧重复重置画布尺寸，减少 2D 闪烁和错位。

当前版本属于渲染方向样片，最终美术还需要根据正式角色立绘、贴图和灯光标定继续细化。

## 资产登记

| 资产 | 路径 | 用途 |
| --- | --- | --- |
| 等身高模 | [`public/assets/models/sylvia-full-high.glb`](../../public/assets/models/sylvia-full-high.glb) | 复用原始 76 骨骼、动作和眼睛建模 |
| 暗黑 2D 图集 | [`public/assets/world2d/mini-dark-sylvia.png`](../../public/assets/world2d/mini-dark-sylvia.png) | 4×3 动作帧，运行时绿幕抠像 |
| 3D 预览源码 | [`src/demos/dark-sylvia-boss-demo.ts`](../../src/demos/dark-sylvia-boss-demo.ts) | 阶段控制、灯光、材质 uniform 和 2D Canvas |
| 预览样式 | [`src/demos/dark-sylvia-boss-demo.css`](../../src/demos/dark-sylvia-boss-demo.css) | 双画布布局与响应式控制条 |

## 验收清单

- 4 个阶段按钮可以切换材质参数与动作片段。
- Eye 材质保留原始模型和虹膜纹理，仅叠加可见的紫红 Boss 通道重映射。
- 2D 图集按真实帧宽高居中裁切，避免错位和逐帧重置画布造成的闪烁。
- 生产构建包含 `boss-preview.html`，`npm run check` 全绿后再合并。
