# CONTRIBUTING.md — 协作与贡献说明

欢迎通过 Issue、Discussion 或 Pull Request 参与 Isekai（《试印版人生》）的问题反馈、缺陷修复与后续改进。关于代码结构、复用边界与文档同步要求，请同时查阅 [AGENTS.md](AGENTS.md)。

## 1. 反馈与沟通入口

- **[GitHub Discussions](https://github.com/azwosile/Isekai/discussions)**：版本公告、试玩心得、开放想法与使用咨询。
- **[GitHub Issues](https://github.com/azwosile/Isekai/issues)**：可复现的 Bug 反馈、具体改进建议与开发维护任务单。建单时请优先选用对应模板，写清复现步骤、运行方式（离线 HTML 还是本地开发服）以及浏览器与显卡信息。
- 协作者内部任务流转在私有 GitHub Project 中维护，公开仓库中不提供外部直链。

## 2. 开发与提交规范

### 分支命名

请始终从最新 `main` 切出新分支，不直接向 `main` 推送：

- `feat/<简短描述>` 或 `feat/<issue编号>-<简短描述>`：新增功能或体验改进
- `fix/<简短描述>` 或 `fix/<issue编号>-<简短描述>`：缺陷修复
- `docs/<简短描述>`：文档更新与勘误
- `refactor/<简短描述>`：结构整理或共享接口调整
- `spike/<简短描述>`：独立技术验证（默认不直接合入 `main`）

### Commit 信息（Conventional Commits）

- `feat(scope): ...` — 新功能或玩法改进
- `fix(scope): ...` — 问题修复
- `docs(scope): ...` — 文档变更
- `refactor(scope): ...` — 代码或目录重构
- `perf(scope): ...` — 性能优化
- `chore(scope): ...` — 构建配置、模板与工程维护

### 本地检查与 PR 要求

1. 在提交 PR 前，请先在根目录运行 `npm run check`，确认类型检查、全部单元测试与生产构建均通过。
2. 如改动涉及主线、旁白、配乐、第三关或终章，且需要同步仓库内的离线单文件，请运行 `npm run demo:opening` 或 `npm run story` 并在 PR 中说明验证情况。
3. PR 描述应写明关联 Issue（如 `Closes #<编号>`）、改动范围、受影响的文档同步情况，以及实测过的浏览器环境或尚未验证的部分。
4. 合并方式默认采用 **Squash and merge**，以保持 `main` 历史整洁；涉及跨维共享接口（`src/shared/state/`、`src/bridge/runtime.ts`）、核心入口或大范围文档调整的 PR 须经过审阅后再合入。

## 3. 素材与署名要求

- 请勿向仓库提交版权不明的第三方模型、贴图、音频，或包含本机私有路径的临时文件。
- 若调整游戏背景音乐或音频剪辑方式，须同步核对并更新 [public/assets/audio/bgm/配乐表与署名.md](public/assets/audio/bgm/配乐表与署名.md) 及游戏内署名文本。
