# 素材归档与 GitHub 提交清单

> **历史归档**：本文保留自开发过程，部分描述已被后续版本取代。当前现行说明请看 [docs/README.md](../README.md)。

## 本次整编范围

本次把工作区里已经能通过构建的演示、角色素材和关卡素材纳入同一份仓库清单。运行时资产放在 `public/`，可复用源码放在 `src/` 或 `experiments/`，设计与验收说明放在 `docs/`。

## 可直接访问的演示

| 入口 | 内容 |
| --- | --- |
| `/` | 一体化 3D ↔ 2D 主工程 |
| `/boss-preview.html` | 暗黑希尔薇娅 Boss 的 3D 材质和 2D 小人阶段预览 |
| `/level2.html` | 第二关「风的刻度」跨次元试玩 |
| `/selfie-demo.html` | 自拍入画镜头样片 |
| `/demos/` | 离线演示画廊 |

## 资产分区

- `public/assets/models/` 放 Q 版和等身 GLB。
- `public/assets/world2d/` 放四季回廊图集、背景层和暗黑希尔薇娅图集，具体约定见该目录的 README。
- `public/assets/enemies/` 放棱晶花瓣精灵的动作帧和图集。
- `docs/figures/` 放设计说明使用的概念图和精灵参考图。
- `src/demos/` 放可由 Vite 直接加载的演示源码。
- `src/levels/windclock/` 放第二关的逻辑、场景、纸片视图和单测。
- `scripts/` 放离线演示构建和素材生成脚本，包括 `make_dark_sylvia_palette.py`。

## 提交前检查

```sh
npm run check
git diff --check
```

`archives/` 是本地工作区快照，包含重复源码和压缩包，不进入运行时和主分支。需要交付历史快照时，使用 GitHub Release 或外部归档存储，不把快照复制到仓库源码树。
