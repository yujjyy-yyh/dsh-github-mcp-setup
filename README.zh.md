<p align="center"><img src="./assets/icon-180.png" width="76" height="76" alt="GitHub MCP Setup 图标"></p>

<h1 align="center">GitHub MCP Setup</h1>

<p align="center">给 DeepSeek Harness（DSH）用的 GitHub MCP 配置插件：苹果风设置页，三步把 GitHub 连成可用的 MCP 工具。</p>

<p align="center"><a href="./README.md">English</a> · <a href="./README.zh.md">简体中文</a></p>

## 它解决什么

过去在 DSH 里连 GitHub MCP，要手动装 `mcp-remote`、准备 OAuth 客户端文件、改 profile 补丁，还要自己排查端口、回调和工具是否连上。这个插件把这些步骤收进一个设置页：

- **自带 GitHub OAuth App 授权**：你创建一次自己的 GitHub OAuth App，填 Client ID 和 Client Secret；插件在本机回环地址完成授权回调与换取令牌。
- **自动配置连接器**：授权成功后通过 DSH 官方 `connectors` 服务写入名为 `github-mcp` 的 Streamable HTTP MCP 连接，地址为 `https://api.githubcopilot.com/mcp/`，不需要手工编辑 YAML。
- **自动验证**：连接后调用 DSH 的 MCP 探针，确认能连上并列出可用工具数量与名称。
- **原生体验**：以 `plugins.bundle.config` 槽位挂进插件详情页，跟随 DSH 浅色/深色主题；带分步引导、复制回调地址、等待授权、重试、断开连接和出错提示。
- **隐私优先**：OAuth App 凭据保存在本机 DSH 凭据库，访问令牌由 DSH Connectors 保存；不写入插件配置，不出现在状态接口和日志里。
- **自动续期**：如果 GitHub 签发的访问令牌带有刷新令牌和有效期，插件会在过期前自动换取新令牌并更新连接器；如果 OAuth App 没有签发刷新令牌，只需在旧令牌失效后重新授权。

## 界面截图

| 凭据已保存 · 等待授权 | 已连接 · 已验证 46 个工具 |
| --- | --- |
| ![GitHub MCP 设置页：OAuth App 凭据已保存，显示使用 GitHub 授权按钮](./assets/screenshots/01-authorize.webp) | ![GitHub MCP 设置页：GitHub 已连接，已验证 46 个工具](./assets/screenshots/02-connected.webp) |

## 环境要求

- DeepSeek Harness Web 版，插件声明 `engines.dsh: ^0.3.0-rc.2 || ^0.4.0-rc.2`（在 DSH `0.3.0-rc.2` 上开发，并已适配、实测 DSH `0.4.0-rc.2`）。
- Node.js 22 或更高（DSH 自带运行时即可）。
- 一个 GitHub 账号，以及要访问的仓库所需权限。
- **授权时，浏览器和 DSH 需要在同一台机器上**，或者你能把 DSH 所在机器的 `127.0.0.1:3334` 转发到浏览器所在机器。OAuth 回调地址固定为 `http://127.0.0.1:3334/oauth/callback`，端口暂不可配置。

## 安装

在 DSH 的插件管理器里搜索 `dsh-github-mcp-setup` 安装（本地开发可直接选择该项目目录/打包产物），或者用 DSH CLI：

```bash
dsh plugin --profile desktop add dsh-github-mcp-setup
```

把 `desktop` 换成你实际使用的 profile 名称。安装或更新后按 DSH 提示刷新页面或重启；如果插件没有出现在设置里，先确认 DSH 版本满足 `engines.dsh`。

## 三步连接

### 1. 创建一次 GitHub OAuth App

在浏览器打开 **GitHub → Settings → Developer settings → OAuth Apps → New OAuth App**，或者直接访问 <https://github.com/settings/applications/new>。

| 字段 | 填什么 |
| --- | --- |
| Application name | 随意，例如 `DSH GitHub MCP` |
| Homepage URL | 可填 `https://github.com/github/github-mcp-server`，或任何有效网址 |
| Authorization callback URL | **必须**是 `http://127.0.0.1:3334/oauth/callback` |

点 **Register application** 后，记下 **Client ID**，再点 **Generate a new client secret** 生成 **Client Secret**。Secret 只显示一次，请直接粘贴到插件里；不要发给任何人，也不要提交到仓库。

> 为什么是自己建 OAuth App？DSH 目前不托管这个 GitHub OAuth 应用的客户端密钥，所以由你持有并只保存在本机。插件不会内置任何共享密钥。

### 2. 在插件设置页保存凭据

打开 **设置 → 插件 → GitHub MCP 连接**。首次打开时设置页会显示三步进度。

1. 按提示创建 OAuth App，回调地址可直接点卡片里的「复制」。
2. 把 **Client ID** 和 **Client Secret** 粘贴到输入框，点「保存并继续」。
3. 插件把凭据存入本机 DSH 凭据库，并进入下一步。之后卡片只显示掩码后的 Client ID 和「已保存」状态；要更换时点「修改」，Secret 留空表示不更改。

### 3. 授权 GitHub 并等待验证

点「使用 GitHub 授权」。插件会打开新标签页到 GitHub 授权页，请求以下权限范围：

`repo read:org read:user user:email`

在新标签页里确认授权。看到「授权成功」后可以关闭该标签页，回到 DSH 设置页。页面会自动轮询并依次显示：

1. 等待 GitHub 授权；
2. 正在换取访问令牌；
3. 正在保存连接；
4. 正在验证可用工具；
5. **GitHub 已连接**，并显示可用工具数量和部分工具名。

如果弹窗被拦截，页面会显示「打开 GitHub 授权页」的兜底链接；也可以取消后重试。授权请求 10 分钟有效，超时后重新点一次即可。

## 权限与数据流

- **发给 GitHub 的内容**：浏览器向 `github.com/login/oauth/authorize` 发送 Client ID、回调地址、state 和权限范围；插件 Host 用授权码 + Client ID + Client Secret 向 `github.com/login/oauth/access_token` 换取访问令牌。之后 DSH 用 `Authorization: Bearer <token>` 连接 `https://api.githubcopilot.com/mcp/`。GitHub 工具调用本身由 DSH 与 GitHub MCP 完成，插件只做配置和验证。
- **存储位置**：
  - OAuth App 的 Client ID 和 Client Secret 存在 DSH 凭据库，引用名为 `DSH_GITHUB_MCP_SETUP_CLIENT_ID` 和 `DSH_GITHUB_MCP_SETUP_CLIENT_SECRET`。
  - 若 GitHub 返回刷新令牌和有效期，它们会保存在同一个本机凭据库中，引用名为 `DSH_GITHUB_MCP_SETUP_REFRESH_TOKEN`、`DSH_GITHUB_MCP_SETUP_ACCESS_EXPIRES_AT`、`DSH_GITHUB_MCP_SETUP_REFRESH_EXPIRES_AT`，仅用于向 GitHub 的 `access_token` 接口续期。
  - 访问令牌由 DSH Connectors 按它自己的引用规则保存，并写入 profile 的一行 `mcp-server-github-mcp` 连接器配置。
  - 插件配置文件（`cordis.patch.yml`）里只有一个 Host 插件入口，没有任何密钥或令牌。
- **不会做的事**：不把密钥或令牌写进日志、状态接口、插件详情或页面 HTML；不托管第三方服务器；不读取你的浏览器 Cookie。
- **OAuth state**：随机 256 位、一次性使用、10 分钟过期、用常量时间比较；错配的伪造回调不会中断合法授权。
- **令牌续期**：当 GitHub 返回 `expires_in` 和 `refresh_token` 时，插件会在访问令牌过期前 5 分钟内自动刷新（DSH 重启后也会检查），保存轮换后的刷新令牌并更新连接器。如果 GitHub 拒绝续期或刷新令牌本身过期，在卡片里重新授权即可。从 1.0.1 及更早版本升级后需要重新授权一次，因为旧版本没有保存刷新令牌。
- **断开连接**：设置页「断开连接」会移除 `mcp-server-github-mcp` 连接器、清除已保存的刷新状态，并尽力调用 GitHub 接口吊销该 OAuth App 的令牌。吊销失败不影响本地移除。之后如果想换 OAuth App，重新点「修改」保存新凭据即可。

令牌的权限取决于你的 GitHub 账号以及所在组织的 OAuth App 策略。如果组织启用了 SAML/SSO 或限制 OAuth App，可能需要在 GitHub 的 Personal settings → Applications 里为对应组织完成 SSO 授权，或请管理员允许你的 OAuth App。

## 常见问题

**保存后提示 Client ID / Client Secret 错误？**  
GitHub 在换取令牌时才校验凭据。常见原因是复制时多带了空格、把 Client Secret 当成 Client ID，或 Secret 已重新生成。回到 OAuth App 页面重新生成 Secret 并更新。

**之前能用，更新后提示 `credential expired`、`HTTP 401` 或「连接未能建立」？**
请升级到 1.0.2 或更高版本，并在卡片里重新授权一次。1.0.1 及更早版本没有保存 GitHub 的刷新令牌，旧访问令牌无法续期。如果该 OAuth App 启用了会过期的用户令牌，之后到期会自动刷新；否则每次 GitHub 让旧令牌失效后重新授权即可。除非确实要更换 OAuth App，不要重新生成或粘贴新的 Client Secret。

**提示回调端口 3334 被占用？**  
关闭占用该端口的程序（例如旧的 `mcp-remote` 桥接或其他插件进程）后重试。回调服务器只在授权过程中短暂运行，取消、超时或回调完成后会关闭。

**授权后提示配置写入锁超时？**  
安装、启用或切换其他插件时，DSH 可能短暂持有 profile 的配置写入锁。插件会在保存连接器阶段自动重试约两分钟，卡片会显示「DSH 正在更新配置，自动重试中…」。如果仍然超时，等另一个插件操作完成后点「重试授权」或「重新检测」即可，无需重新创建 OAuth App。

**提示已有同名服务器 `github-mcp`？**  
在 DSH 的「连接器 / Connectors」里移除或重命名已有的同名服务器再试。插件不会偷偷覆盖别人的连接。

**显示已连接，但工具数量为 0 或验证失败？**  
点「重新检测」。若仍失败：检查 Personal settings → Applications 里该 OAuth App 是否被撤销授权、是否完成组织 SSO；确认 GitHub 账号拥有你要的仓库权限；检查组织是否禁用了 OAuth App 访问。也可以先断开再重新授权。

**我想继续用之前的 `mcp-remote` 配置？**  
本插件使用独立服务器名 `github-mcp`，不需要先卸载旧配置。但两者同时启用可能出现重复工具；确认新插件工作正常后，建议在旧配置里停用或移除旧桥接。

**如何卸载干净？**  
先在设置页点「断开连接」，或到 Connectors 移除 `github-mcp`；再卸载插件。直接在 GitHub 上删除 OAuth App 会让对应令牌立即失效，然后到 Connectors 移除连接器即可。卸载插件不会自动删除 Connectors 里独立保存的连接器。

## 开发与测试

项目没有构建步骤，`client.js` 是可直接加载的浏览器产物，`index.js` 是 ESM Host 入口。

```bash
node --check index.js
node --check client.js
node tests/oauth.test.mjs
node tests/host.test.mjs
```

目录结构：

```
dsh-github-mcp-setup/
├─ index.js               Host 路由、OAuth 流程编排、Connectors 写入与探针
├─ lib/oauth.js           GitHub OAuth 请求与回调页（零依赖）
├─ client.js              DSH Web 客户端 UI（由 apple-ui-designer 子 Agent 设计实现）
├─ icon.svg               原创图标
├─ cordis.patch.yml       DSH bundle 补丁
├─ package.json           DSH 插件清单
├─ locale/                中文/英文插件元数据
├─ docs/                  插件详情页文档
├─ tests/                 OAuth 助手与 Host API 生命周期测试
└─ design/UI-NOTES.md     界面设计说明
```

实现基于 DSH 的 `connectors`、`credentials`、`mcpManager`、`webServer` 服务与 `plugins.bundle.config` 客户端槽位。`engines.dsh` 覆盖已验证的 `0.3.0-rc.2` 与 `0.4.0-rc.2` 版本线；其他 DSH 版本可能因内部 Remote/服务接口变化而不兼容。

## License

[MIT](./LICENSE) © 2026 yujjyy-yyh
