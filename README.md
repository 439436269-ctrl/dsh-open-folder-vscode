# dsh-open-folder-vscode

[![CI](https://github.com/439436269-ctrl/dsh-open-folder-vscode/actions/workflows/ci.yml/badge.svg)](https://github.com/439436269-ctrl/dsh-open-folder-vscode/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/dsh-open-folder-vscode.svg)](https://www.npmjs.com/package/dsh-open-folder-vscode)

在 DeepSeek Harness（DSH）的对话里，**右键文件夹路径链接，直接用 VS Code 打开整个文件夹**。

DSH 的对话把本地路径链接统一交给 `file` 右键菜单处理，而内置的「在侧边栏打开」「使用默认应用打开」等动作只接受普通文件。因此文件夹链接的这些菜单项会全部变灰。这个插件给同一个菜单补上一项 **「用 VS Code 打开文件夹」**：只对目录出现，点击后调用 DSH 内置的应用启动通道，在 VS Code 中打开这个目录。

## 效果

对话里有一个文件夹链接（例如 `[my-project](D:\path\to\my-project)`）时，在链接上点右键：

```text
用 VS Code 打开文件夹     ← 本插件（仅当链接指向真实目录）
在侧边栏打开
在浮窗中打开
在文件夹显示
使用默认应用打开
复制文件路径
…
```

普通文件链接的菜单不变。文件不存在、不是目录或目录校验失败时，本插件不会添加这一项。

菜单项左侧显示 **VS Code 的官方应用图标**：图标由 DSH 内置路由 `/open-in-app/icon/vscode` 从本机已安装的 VS Code 可执行文件提取，再由插件注册的 `contextMenu.icon` 渲染器绘成 14×14 PNG，不在仓库里内置或再分发微软的商标素材。图标加载失败时菜单项仍保留文字，功能不受影响。

## 环境要求

- DSH `0.3.0-rc.4` 与 `0.4.0-alpha.1`（`package.json` 的 `engines.dsh` 为 `^0.3.0-rc.4 || ^0.4.0-alpha.1`）；其他版本未验证。
- 内置的「在应用中打开」（`@deepseek-ai/dsh-host-open-in-app`）可用，并且能识别到本机 VS Code。具体注册表路径发现、可执行文件校验和启动都由 DSH 内核完成，插件不硬编码 VS Code 安装位置。
- VS Code 已安装并在本机桌面会话中可启动。若刚安装完 VS Code，按 DSH 的提示重启后再试。
- 在 Windows 11 上实测；浏览器端通过 DSH 的 `open-in-app/open` 路由调用本机能力，远程/SSH 等没有本机桌面启动器的环境不会成功。

### 已知范围

- **只对当前 Session 工作区内的目录生效。** 插件用 DSH 的 `workspaceFiles.list` 判断目标是否为目录，DSH 会把工作区之外的目录判为 `workspace-file/outside-workspace`。典型用法（Session 目录是工作区根，对话中的链接指向其子目录）满足这个条件。
- 这里说的是**文件夹链接**。`.rs` 等普通文件链接仍由 DSH 内置的默认应用/关联应用菜单处理。
- 需要 DSH 已挂载内置的 `open-in-app`（图标、目录启动都来自它）。

## 安装

### 从 npm 安装（推荐）

```powershell
dsh plugin --profile <profile> add dsh-open-folder-vscode@0.1.2
```

安装后刷新 DSH 页面；未生效时重启 DSH。也可以直接在 DSH 的插件管理器或 dsh-market 中安装（dsh-market 收录以市场目录更新为准）。

### 从 GitHub 源码安装

先克隆仓库到本机：

```powershell
git clone https://github.com/439436269-ctrl/dsh-open-folder-vscode.git
```

然后任选一种方式安装（把路径换成克隆到的本地绝对路径）：

1. **DSH 内置插件管理**：让 DSH Agent 使用 `plugin_manager` 的 `install_bundle`，`target` 指向本地仓库目录。实测返回 `application: "applied"`，并把目录链接进 profile。
2. **DSH CLI**：
   ```powershell
   dsh plugin --profile <profile> add <本地仓库绝对路径>
   ```

安装后刷新 DSH 页面；未生效时重启 DSH。插件没有构建步骤，也没有第三方依赖。

## 使用

1. 在对话里让助手给出一个**可点击的文件夹路径**。可以在消息里写 Markdown 链接，例如 `[my-project](D:\path\to\my-project)`；DSH 会把绝对路径渲染为路径按钮。
2. 在这个文件夹链接上点右键。
3. 点菜单顶部的 **「用 VS Code 打开文件夹」**。VS Code 会打开整个目录，而不是只打开目录里的某一个文件。

如果点击后提示失败，先检查同一会话顶部「在应用中打开 → Visual Studio Code」是否可用；若它也不可用，是 DSH 尚未识别到 VS Code，重启 DSH 后再试。

## 工作方式

```text
对话里的文件夹链接（DSH 给右键菜单的 target.kind 是 "file")
        │
        ▼
ctx.contextMenus.register({ target: "file", order: 50 })
        │  resolve：用 session 的 cwd 解析路径
        │  用 remote.workspaceFiles.list 确认它是目录
        ▼
菜单项「用 VS Code 打开文件夹」
        │  run：POST open-in-app/open
        │  { "app": "vscode", "path": "<目录绝对路径>" }
        ▼
DSH 内置 open-in-app Host → 校验目录 → 启动本机 VS Code
```

- **Host 半** `lib/index.js` 只提供空 `apply()`，让 bundle 可被 Cordis 装载；不新增进程、路由或文件系统权限。
- **Client 半** `lib/client.js` 注册右键贡献、`contextMenu.icon` 图标渲染器并复用官方目录打开路由。只 `require("react")` 这个平台基线模块来画 14×14 的图标，不 import 任何 `@deepseek-ai/*` 客户端包，也不需要打包器。
- 菜单文案放在 DSH 的 locale 服务里，支持简体中文和英文界面。

### 目录结构

```text
dsh-open-folder-vscode/
├─ lib/
│  ├─ client.js          # 浏览器半：右键贡献、图标渲染、路径解析、目录校验、启动请求
│  └─ index.js           # Host 半：空入口
├─ locale/
│  ├─ zh.json            # 插件管理器的中文名称和说明
│  └─ en.json
├─ test/client.test.mjs  # 无依赖单测
├─ icon.svg              # 原创文件夹 + 代码尖括号图标
├─ cordis.patch.yml      # bundle patch：插入一条插件行
├─ VERIFY.md             # 实测记录（已脱敏）
├─ CHANGELOG.md
└─ LICENSE
```

## 开发

```powershell
node --check lib/client.js
node --test test/*.test.mjs
```

当前 10 个单测覆盖：manifest/元数据、路径解析、Session cwd 投影、目录判定的成功/失败/非绝对路径、启动请求的 payload、HTTP/网络错误、右键贡献的注册与目录/文件过滤、菜单图标的渲染属性与注册 key、启动失败。`VERIFY.md` 记录了插件在 DSH 0.3.0-rc.4 上通过真实浏览器右键、加载 VS Code 图标并实际打开 VS Code 文件夹的结果。

## License

[MIT](LICENSE)
