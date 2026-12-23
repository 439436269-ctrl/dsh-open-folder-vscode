# Changelog

## 0.1.1 — 2026-12-23

- 菜单项「用 VS Code 打开文件夹」左侧新增 VS Code 应用图标：注册 `contextMenu.icon` 的 `open-folder-vscode.vscode` 渲染器，读取 DSH 内置 `open-in-app/icon/vscode` 路由（由 Host 从本机 VS Code 提取 PNG）。
- 图标加载失败时降级为纯文字菜单项，不影响打开目录。
- 单测增至 10 个；补充真实 DSH 页面中的图标加载断言（HTTP 200、`image/png`、解码尺寸 32×32、显示尺寸 14×14）。
- 首次发布到 npm。

## 0.1.0 — 2026-12-23

- 首个版本：给 DSH 对话中的目录路径链接增加「用 VS Code 打开文件夹」右键动作。
- 用 `workspaceFiles.list` 判定目录，普通文件链接保持原菜单。
- 复用 DSH 内置 `POST open-in-app/open`（`app: "vscode"`），不自行解析 VS Code 路径或启动 shell。
- 支持中文/英文菜单文案；补充插件管理器元数据和原创 SVG 图标。
- 添加 9 个无依赖单测、GitHub Actions CI、验证记录。
