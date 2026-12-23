# 验证记录

日期：2026-12-23（Asia/Shanghai）  
环境：Windows 11 ARM64；DSH `0.3.0-rc.4`；VS Code（由 DSH 内置应用目录发现，实际启动后以 `code --status` 核对）；Chrome 159 无头自动化仅用于隔离 UI 验证。  
脱敏约定：`<workspace>`、`<tmp>`、`<demo-folder>` 代替本机真实路径、临时目录和测试目录；测试会话是隔离环境中的合成样例。

## L1 — 单测与静态检查

| 检查 | 命令 | 结果 |
|---|---|---|
| 语法 | `node --check lib/client.js`、`node --check lib/index.js` | exit 0 |
| 单元测试 | `node --test test/*.test.mjs` | **10 tests / 10 pass / 0 fail**（v0.1.1） |
| JSON | `package.json`、`locale/en.json`、`locale/zh.json` 解析 | 通过 |
| 图标 | SVG 解析，`36×36` viewBox，大小 < 256 KiB，无脚本/样式/外链图像 | 通过 |

单测覆盖：manifest 与显示元数据、绝对/相对路径解析、Session cwd 投影读取、`isDirectory` 的 `ok:true`/`ok:false`/抛错/相对路径拒绝、启动请求的路径与 `{app:"vscode",path}` 载荷、HTTP 400 与网络错误、`apply()` 注册与目录/文件过滤、中止信号、普通文件菜单不变、`contextMenu.icon` 的 key 与 `<img>` 属性、启动失败时 `failureLabel`。

## L3 — 宿主装载与本机安装

- `plugin_manager` 对 `<local-repo>` 执行 `install_bundle`：
  - `application: "applied"`, `enabled: true`, `changed: true`, `version: "0.1.0"`, `warnings: []`。
  - desktop profile 的 `dependencies` 写入本地链接，`dsh.profile.bundles` 包含 `dsh-open-folder-vscode`。
  - 安装后的 `node_modules/dsh-open-folder-vscode` 是指向源码仓库的符号链接，清单版本为 `0.1.0`。
- `cordis_inspect` Host `Runtime.getVersion` = `0.3.0-rc.4`；Host `Config.listConfigs` 可看到条目 `include:open-folder-vscode`（本插件不导出 Config，状态 `absent` 属预期）。
- 另一个隔离的真实 DSH Web 实例（临时 profile、临时 DSH_HOME、`--no-open --port 0`，真实 Chrome）启动后：
  - `window.__DSH_BOOT__.entries` 包含 `dsh-open-folder-vscode`，`immediately: true`。
  - 页面实际请求并加载了 `dsh-open-folder-vscode/client.js`。
  - 页面 console/pageerror 无报错；右键触发时插件的 `resolve` 被调用。

## 公开仓库与 CI

- 仓库：`https://github.com/439436269-ctrl/dsh-open-folder-vscode`，公开，默认分支 `main`，topics 含 `dsh-plugin`、`deepseek-harness`。
- 首次推送的提交由作者 `439436269-ctrl` 提交；远端 HEAD、GitHub API commit SHA 与本地 `git rev-parse HEAD` 一致。
- GitHub Actions `ci` 在首次代码提交上运行完成：`test (22)` = success，`test (24)` = success（Node 22 / 24：语法检查 + 9 个单测）。
- 发布前对仓库运行 `publish-scrub --profile generic-repo`：11 个文件扫描，`blocked: 0`、`review: 0`；git 配置无 token 或临时 Authorization header。

## L4 — 真实右键菜单与打开 VS Code

测试环境为隔离的真实 DSH Web 实例：临时 profile 中安装本插件（目录 junction 指向源码），使用独立的临时 DSH_HOME，Chrome 无头窗口登录该临时实例。为了复现 DSH 把路径渲染成 `file` 目标和聊天消息格式，在隔离 HOST 中放置了一条合成的助手消息，包含一个指向 `<demo-folder>` 的 Markdown 文件夹链接和一个指向 `<demo-folder>\src\main.rs` 的普通文件链接。`<demo-folder>` 在 `<workspace>` 内。

实测结果：

1. 右键 `<demo-folder>` 链接，菜单第一项为 **「用 VS Code 打开文件夹」**；其余内置项仍在，顺序与本插件 `order: 50` 的设计一致。
2. 右键普通文件 `main.rs`，菜单中**没有**「用 VS Code 打开文件夹」；普通文件继续走内置默认关联应用项。
3. 点击文件夹菜单的插件项：
   - 页面发出 `POST open-in-app/open`，监听到的响应状态为 **HTTP 200**。
   - 页面没有失败提示，console 无报错。
   - 本机 VS Code 的 `code --status` 出现新窗口 **`open-this-folder - Visual Studio Code`**，其 `Workspace Stats` 显示 **`Folder (open-this-folder): 1 files`**。
   - VS Code 用户 `workspaceStorage` 新目录的 `workspace.json` 记录 `folder` 为 `file:///<demo-folder>`（实际测试路径在 `<tmp>` 下）。

结论：对话文件夹链接 → 插件菜单项 → DSH 内置目录打开通道 → 本机 VS Code 打开整个测试文件夹，链路已实测。

## v0.1.1 — VS Code 图标实测

在隔离的临时 profile/DSH_HOME 中重新用真实 Chrome 打开 DSH 0.3.0-rc.4 Web：

1. 页面启动载荷包含 `dsh-open-folder-vscode`，实际加载了 `lib/client.js`，无 console warning/error。
2. 右键测试目录链接，菜单首项仍为「用 VS Code 打开文件夹」。
3. 该项内恰好有 1 个 `<img>`：
   - `src="open-in-app/icon/vscode"`；
   - 网络响应 **HTTP 200**，`content-type: image/png`；
   - 解码后 `naturalWidth=32`、`naturalHeight=32`、`complete=true`；
   - 显示尺寸 `14×14`，`alt=""`、`draggable=false`。
4. 目视隔离页面的截图确认图标是 VS Code 的蓝色标志，位于菜单文字左侧。图标由 DSH Host 从本机 VS Code 提取，插件仓库不包含该商标 PNG。

图标加载失败时 `VsCodeIcon` 在 `onError` 后返回 `null`，只是不显示图标，不会影响菜单项的点击与打开目录逻辑。

## 边界与未直接进行的验证

- 验证时原示例项目目录已不在磁盘，因此 UI 实际启动使用本次测试自建的临时目录 `<demo-folder>`；插件对路径无硬编码，适用条件仅为目录存在且通过 Session 工作区校验。
- 没有真实文件夹链接的桌面窗口直接点击：对桌面窗口的 Computer Use 授权请求超时，故交互验证在隔离的真实 DSH Web 实例上完成。desktop profile 的安装结果由 `plugin_manager` 的 `application: "applied"`、profile manifest、符号链接与运行版本核对确认。
- 未验证 macOS/Linux、未验证工作区外目录（实现按 DSH `workspaceFiles.list` 的工作区约束返回空菜单项）。
- 测试使用的临时 DSH_HOME/profile/服务器和演示文件在验证后删除；验证时打开的 VS Code 测试窗口已不在 `code --status` 的当前窗口列表中。
