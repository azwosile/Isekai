# 白潮回廊 · 3D 异世界绘本光影参考

这个实验分支保存 WhiteTide-Sunlit 光影版。场景和比例人形完全由几何生成，不需要外部角色、贴图或服务。主线手册见 [docs/08](https://github.com/azwosile/Isekai/blob/main/docs/08-白潮回廊-3D异世界场景渲染.md)。该实验独立运行，不注册游戏世界。

## 复现

在 `experiments/white-tide` 目录使用 Node.js 24.12+。构建后双击 `dist/Arcade.html`。第一次安装依赖需要访问 npm，生成的页面离线运行。自动化测试和截图使用本机桌面 Chrome 与 WebGL 2。

```powershell
npm ci
npm run typecheck
npm run build
npm test
node reference.mjs
node motion.mjs
```

| 入口 | 用途 |
| --- | --- |
| `main.ts`、`shell.html`、`build.mjs` | 独立预览的按键、控制栏、时钟和单页打包 |
| `scene.ts`、`coast.ts` | 相机与步行、合批几何、自定义属性和比例人形 |
| `light.ts`、`sun.ts`、`glow.ts` | 色板、三次绘制的调度、材质和局部光晕 |
| `check.mjs` | 检查光影、换色、视角、移动、移动端布局、网络请求，输出实机截图与 `dist/report.json` |
| `reference.mjs` | 从材质 uniform 读取四套配色，直接截取 8 个 960 × 540 参考帧，输出到 `dist/reference/` |
| `motion.mjs` | 预热 26 帧，每段测 100 帧，输出 `dist/motion.json`。记录浏览器 RAF 间隔，单独运行以减少干扰 |

数字键 1–4 切换青瓷、琥珀、月蓝、蔷薇。L 切换基础与增强光，滑杆调整 8°–60°。WASD、拖拽、滚轮控制行走与镜头，V 切机位，M 切人形，H 净屏，R 复位。用 `?clean&still&empty&p=0&sun=13` 对齐青瓷无人机位。基础光照加 `&flat`，月蓝改成 `p=2`。

移植场景时复用 `createScene` 的宿主时钟接口。独立预览的窗口监听和 RAF 只留在该页。光照内含为引桥量身定制的位置与尺度，换关卡前按手册核对。远景无完整碰撞，极斜视角的反射可能拉伸。此处不包含高模跑动版本。
