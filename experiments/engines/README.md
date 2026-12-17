# Isekai · HTML5 引擎实验（#8）

在本目录运行 `npm ci`、`npm run check`、`npm run build`。准备 Python 环境后执行以下命令。

```sh
python -m pip install playwright pillow
python -m playwright install chromium
python probe.py
```

- `dist/sizes.json` 记录各入口单独打包的字节数及 gzip 体积。类型探针验证各引擎入口的 TypeScript 调用。
- `dist/results.json` 记录 7 个绘制样例与 5 组画布实验。脚本启动本机静态服务器，逐页采样，检查画面中心与角落像素。
- 固定 640 × 360 起步。每个组合预热 10 帧、采样 60 帧，每帧切换一次。统计显隐、焦点交接与提交绘制的同步耗时（ms），另测键盘事件路由和 800 × 450 画布调整。
- `heapBytes` 取 CDP 主动 GC 后 JS 堆使用量。GPU 显存、最终呈现延迟和游戏素材开销另计。
- 运行 `python -m http.server 8080 --bind 127.0.0.1 --directory dist` 后可打开 `http://127.0.0.1:8080/?id=three`，替换为 `canvas`、`phaser`、`pixi`、`playcanvas`、`babylon` 或 `konva` 查看各自的绘制样例。
