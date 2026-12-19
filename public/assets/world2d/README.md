# 2D 运行时素材

本目录存放 `world_2d` 运行时会直接读取的图集、背景层和角色纸片素材。路径由 Vite 的 `import.meta.env.BASE_URL` 解析，开发服务器和生产预览都使用同一套相对路径。

## 资产清单

| 文件 | 用途 | 运行时入口 |
| --- | --- | --- |
| `assets2d.json` | 四季回廊的基础图集与原始 mini 角色数据 | `experiments/season-ac-demo/renderer2d.ts` |
| `mini-dark-sylvia.png` | 暗黑希尔薇娅 4×3 动作图集，保留绿幕供 Canvas chroma key 抠像 | `src/demos/dark-sylvia-boss-demo.ts` |
| `sky.webp` | 2D 画片天空背景层 | 关卡/演示按需加载 |
| `ruins.webp` | 废墟远景层 | 关卡/演示按需加载 |
| `stone.webp` | 石台与地面层 | 关卡/演示按需加载 |
| `frost.webp` | 冰霜前景装饰层 | 关卡/演示按需加载 |
| `white-tide-platform.png` | 白潮平台参考贴图 | 关卡/演示按需加载 |

## `mini-dark-sylvia.png` 约定

- 图集尺寸为 `1448 × 1086`。
- 分成 4 列 × 3 行，共 12 个动作帧。
- 角色主体使用低亮度星紫、冷青、蓝紫与暗金色阶。
- 绿色背景是有意保留的运行时抠像底色，不能在导出时直接裁掉，否则会破坏现有的 Canvas 透明化流程。
- 需要查看完整 Boss 3D + 2D 阶段时打开 `/boss-preview.html`。

## 编辑流程

先从 `assets2d.json` 提取原始 mini 图集，再运行仓库内的素材生成脚本或在图像编辑器中完成色板调整。生成后应检查透明边缘、12 个帧的裁切范围和页面缩放，最后运行 `npm run check`。
