# Changelog

## 0.1.0 — 2026-12-23

- 首个版本：给 DSH 对话中的目录路径链接增加「用 VS Code 打开文件夹」右键动作。
- 用 `workspaceFiles.list` 判定目录，普通文件链接保持原菜单。
- 复用 DSH 内置 `POST open-in-app/open`（`app: "vscode"`），不自行解析 VS Code 路径或启动 shell。
- 支持中文/英文菜单文案；补充插件管理器元数据和原创 SVG 图标。
- 添加 9 个无依赖单测、GitHub Actions CI、验证记录。
