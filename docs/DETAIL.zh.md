## GitHub MCP 连接

在自己的 DSH 插件详情页里完成 GitHub 授权，把 GitHub 变成 Agent 可以直接使用的 MCP 工具。

### 在哪里使用

安装后打开 **设置 → 插件 → GitHub MCP 连接**，详情页会出现三步设置卡片。整个过程不需要编辑 JSON/YAML，也不需要手动安装 `mcp-remote`。

### 三步上手

1. **创建一次 OAuth App**：打开 [GitHub OAuth Apps](https://github.com/settings/applications/new)，Application name 和 Homepage URL 任意填写，**Authorization callback URL 必须填** `http://127.0.0.1:3334/oauth/callback`（卡片上可一键复制）。注册后复制 Client ID，并生成一个 Client Secret。
2. **保存凭据**：在卡片中粘贴 Client ID 和 Client Secret，点「保存并继续」。凭据会写入本机 DSH 凭据库；之后只显示掩码的 Client ID，Secret 不再显示。点「修改」可更换，Secret 留空表示不改。
3. **授权并等待验证**：点「使用 GitHub 授权」，在打开的新标签页里同意授权；看到「授权成功」后回到 DSH。卡片会自动显示等待授权、换取令牌、保存连接、验证工具，最后显示「GitHub 已连接」以及可用工具数量。

授权请求的权限范围是 `repo read:org read:user user:email`。新授权的工具在之后的对话中由 DSH 自动加载；如果当前会话没有出现 GitHub 工具，新开一个会话即可。

### 它会改动什么

- 在 profile 中新增一行 MCP 连接器：`id: mcp-server-github-mcp`，`serverName: github-mcp`，类型为 Streamable HTTP，地址 `https://api.githubcopilot.com/mcp/`，认证方式为 Bearer Token。
- 在 DSH 凭据库中保存 `DSH_GITHUB_MCP_SETUP_CLIENT_ID`、`DSH_GITHUB_MCP_SETUP_CLIENT_SECRET`，以及由 DSH Connectors 管理的 GitHub 访问令牌。若 GitHub 签发刷新令牌和有效期，插件也会在本机保存它们，以便在访问令牌过期前自动续期并更新连接器，无需反复登录。
- 插件自身的配置项为空；不会修改其他插件，也不会覆盖已有的同名连接器（如有冲突会提示你先处理）。

### 数据、网络与风险

- 授权码、Client Secret 和访问令牌只与会话所连接的 GitHub（`github.com` / `api.githubcopilot.com`）交换。DSH 随后会直接连接 `https://api.githubcopilot.com/mcp/` 并使用你的令牌访问 GitHub；具体能读写哪些仓库、Issue、PR 等取决于你授予的权限、账号和组织策略。工具调用由 GitHub MCP Server 执行，本插件不代理、不转发、不记录工具调用内容。
- 密钥只存在本机 DSH 凭据库，不会出现在插件配置、状态接口、日志或页面源码中。OAuth state 随机且一次性使用，10 分钟过期。
- 从 1.0.1 或更早版本升级后，需要在更新过的卡片里重新授权一次：旧版本丢弃了刷新令牌，已经过期的访问令牌无法续期。主动断开连接或更换 OAuth App 凭据时，插件会清除已保存的刷新状态。
- 授权回调固定在本机 `127.0.0.1:3334`。授权期间该端口会短暂监听；取消、超时或回调完成后自动关闭。浏览器与 DSH 不在同一台机器时，需要自行转发该端口。
- 若组织启用了 SAML SSO 或限制 OAuth App，需要在 GitHub 上为组织批准该 OAuth App，否则授权可能成功但工具调用没有权限。

### 断开与关闭

- 点卡片里的「断开连接」会移除 `github-mcp` 连接器，并尽力吊销本次 OAuth App 令牌；吊销失败不影响本地移除。
- 仅关闭/停用插件时，已保存的 `github-mcp` 连接器仍然保留；需要彻底断开请在卡片里操作，或到 DSH Connectors 中手动移除。
- 卸载插件不会自动删除 Connectors 里的连接器；卸载前先断开，或卸载后在 Connectors 中删除 `github-mcp`。

### 限制与排查

- 每个 DSH 实例只管理一个名为 `github-mcp` 的连接；回调端口 3334 目前固定。
- 提示 Client ID/Secret 错误：GitHub 只在换取令牌时校验，请重新复制或重新生成 Secret。
- 端口被占用：关闭占用 3334 的程序（例如旧的 `mcp-remote` 桥接）后重试。
- 之前正常、后来提示 `credential expired` 或 HTTP 401：升级到 1.0.2+，打开插件卡片重新授权一次。之后带有刷新令牌的访问令牌会自动续期。
- 已连接但工具验证失败：点「重新检测」，并确认 GitHub 授权未被撤销、组织策略允许、账号有仓库权限；必要时断开后重新授权。
- 完整说明与排查见项目 [README.zh.md](https://github.com/yujjyy-yyh/dsh-github-mcp-setup/blob/main/README.zh.md)。
