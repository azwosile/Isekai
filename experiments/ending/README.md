# 试印版人生 · 终章《相纸上的名字》

第三关最后一次快门之后，桌上留下《金叶回廊》与 NO.03。造物相机从相纸中读出缺失的立体层。房角的打印舱亮了。

## 试玩

[在线试玩](https://isekai-sylvia-finale.peacefulelm32.chatgpt.site) · [离线单页](../../public/demos/ending.html) · [终章适配稿](终章适配稿.md)

在仓库根目录启动开发服务后访问 /demos/ending.html，或用 Chrome、Edge 打开下载后的 ending.html。需要 WebGL 2，全部资源已经内嵌。仅转发这一个 HTML 即可离线试玩。

- 「进入终章」自动播放开场并走到房角。入舱前约两秒会提示「抵达后按 E 正式打印」。站稳后，按 E 或直接点屏幕下方的金色按钮继续。提示会保留到操作完成。
- 「自动演出」全程约 68 秒。靠近时会提示「即将自动打印」，停稳后也可以按 E 或点击金色按钮立即开始。Esc 暂停或继续，暂停时可以切换是否自动打印。
- 通关结果停在 02:18，点击「重播」回到标题。
- 网址后加 #after-boss 可跳过独立标题。此入口不会连接或修改第三关。

## 故事与素材

「终章适配稿.md」包含剧情、镜头节奏、与定稿的差异及分支参考。NO.03 是一次真实第三关通关的静态样片，保留了当时的取景。由于终章独立运行，游玩时不会从第三关传入本局照片或存档。

## 重新构建

在仓库的 experiments/ending 目录内，使用 Node 24 和 pnpm 11 执行 `pnpm install --frozen-lockfile` 和 `node build.cjs`，生成 public/demos/ending.html。构建直接引用仓库 public/assets/models 下的两个 GLB。渲染模块保留终章发布时的版本，独立于主工程运行。

- room.js 与 props.js 搭建终章客厅、照片、桌面路线和打印舱。
- cast.js 负责角色动作与打印粒子。flight.js 绘制从 NO.03 白边飞向打印机的薄片、星点与逐渐扩大的螺旋光带。blocking.js 负责摄影、走位和打印。last.js 负责回到现实、交互、字幕和声音。shell.html 提供全屏界面。
- build.cjs 顺序拼接这些片段并调用 esbuild。游戏角色、着色器和五层蓝光打印特效取自 Isekai 仓库 ed21f6e。等身模型采用 EP6 网页低模，Q 版采用 EP4 Web 版。
- ginkgo.png 和 no03.png 来自第三关 feat/third-need-QTE-fix 版本 26e11c8 的 Chrome 实机画面。相机只扫过相纸白边。肖像在整段演出中保持静止。
