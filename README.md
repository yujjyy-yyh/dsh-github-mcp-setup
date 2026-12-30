<p align="center"><img src="./assets/icon-180.png" width="76" height="76" alt="GitHub MCP Setup icon"></p>

<h1 align="center">GitHub MCP Setup</h1>

<p align="center">A GitHub MCP setup plugin for DeepSeek Harness (DSH) — an Apple-style settings card that connects GitHub in three steps.</p>

<p align="center"><a href="./README.md">English</a> · <a href="./README.zh.md">简体中文</a></p>

## What it does

Connecting GitHub MCP in DSH used to mean installing `mcp-remote` by hand, preparing an OAuth client file, patching your profile, and debugging ports, callbacks and tool availability yourself. This plugin folds that into one polished settings page:

- **Your own GitHub OAuth App, guided in place.** Create the app once, paste its Client ID and Client Secret, and the plugin handles the authorization-code callback and token exchange on a loopback address.
- **Automatic connector setup.** After authorization the plugin uses DSH's own `connectors` service to save a Streamable HTTP MCP connector named `github-mcp` at `https://api.githubcopilot.com/mcp/`. No hand-written YAML.
- **Automatic verification.** It calls DSH's MCP probe and reports how many tools are available and which ones, so “connected” means more than “the file was saved”.
- **Native feel.** It mounts into the plugin detail page through the `plugins.bundle.config` slot, follows DSH light and dark themes, and includes step progress, copy-callback, waiting, retry, disconnect and clear error states.
- **Private by default.** OAuth App credentials live in the local DSH credential store; the access token is owned by DSH Connectors. Neither is written to plugin config, returned by the status API, or logged.
- **Automatic token renewal.** When GitHub issues an expiring token with a refresh token, the plugin saves both and renews the access token before it expires, then updates the Connector. If your OAuth App does not issue refresh tokens, simply authorize again when GitHub invalidates the old token.

## Screenshots

| Setup saved · ready to authorize | Connected · 46 tools verified |
| --- | --- |
| ![GitHub MCP setup card with saved OAuth App credentials and an authorization button](./assets/screenshots/01-authorize.webp) | ![GitHub MCP setup card showing GitHub connected with 46 verified tools](./assets/screenshots/02-connected.webp) |

## Requirements

- DeepSeek Harness **Web**, with `engines.dsh: ^0.3.0-rc.2 || ^0.4.0-rc.2`. Developed on DSH `0.3.0-rc.2` and updated and tested on DSH `0.4.0-rc.2`.
- Node.js 22+ (the DSH runtime is enough).
- A GitHub account with access to the repositories you want the tools to use.
- **During authorization, the browser and DSH should be on the same machine**, or `127.0.0.1:3334` on the DSH host must be reachable from the browser. The callback URL is fixed at `http://127.0.0.1:3334/oauth/callback`; the port is not configurable yet.

## Install

Install `dsh-github-mcp-setup` from the DSH plugin manager (for local development, point it at this project directory or its packed tarball), or use the DSH CLI:

```bash
dsh plugin --profile desktop add dsh-github-mcp-setup
```

Replace `desktop` with your profile name. Refresh the DSH page or restart as prompted. If the bundle does not appear, first check that your DSH version satisfies `engines.dsh`.

## Connect in three steps

### 1. Create a GitHub OAuth App (once)

Open **GitHub → Settings → Developer settings → OAuth Apps → New OAuth App**, or go straight to <https://github.com/settings/applications/new>.

| Field | Value |
| --- | --- |
| Application name | Anything, e.g. `DSH GitHub MCP` |
| Homepage URL | `https://github.com/github/github-mcp-server`, or any valid URL |
| Authorization callback URL | **Must be** `http://127.0.0.1:3334/oauth/callback` |

Click **Register application**, note the **Client ID**, then click **Generate a new client secret** and copy the **Client Secret**. It is shown once; paste it straight into the plugin. Do not share it or commit it to a repository.

> Why my own OAuth App? DSH does not ship a hosted client secret for this GitHub OAuth flow, so you own the app and its secret stays on your machine. The plugin contains no embedded or shared client secret.

### 2. Save credentials in the plugin card

Open **Settings → Plugins → GitHub MCP setup**. The card shows a three-step progress indicator.

1. Follow the short instructions and create the OAuth App; the callback URL has a one-click **Copy** button.
2. Paste the **Client ID** and **Client Secret** and choose **Save and continue**.
3. The plugin stores both in the local DSH credential store and moves to the next step. Afterwards only a masked Client ID and a “Saved” badge remain visible. Click **Edit** to change them; leave the secret blank to keep the stored value.

### 3. Authorize GitHub and wait for verification

Click **Authorize with GitHub**. A new tab opens on GitHub requesting these scopes:

`repo read:org read:user user:email`

Approve the request. Once the tab says **Authorization complete**, close it and return to DSH. The card polls automatically and moves through:

1. waiting for GitHub authorization;
2. exchanging the authorization code for an access token;
3. saving the connector;
4. verifying available tools;
5. **GitHub is connected**, showing the tool count and some tool names.

If the pop-up is blocked, the card offers an “Open GitHub authorization page” fallback link. You can also cancel and retry. An authorization request is valid for 10 minutes; if it times out, start it again.

## Permissions and data flow

- **What reaches GitHub:** the browser sends Client ID, redirect URI, state and scope to `github.com/login/oauth/authorize`; the plugin Host exchanges the authorization code, Client ID and Client Secret at `github.com/login/oauth/access_token` for an access token. DSH then connects to `https://api.githubcopilot.com/mcp/` with `Authorization: Bearer <token>`. Tool calls themselves are between DSH and the GitHub MCP server; the plugin only configures and verifies the connection.
- **Where things are stored:**
  - The OAuth App's Client ID and Client Secret are stored in the DSH credential store under `DSH_GITHUB_MCP_SETUP_CLIENT_ID` and `DSH_GITHUB_MCP_SETUP_CLIENT_SECRET`.
  - When GitHub returns them, the refresh token and expiry timestamps are stored in the same credential store under `DSH_GITHUB_MCP_SETUP_REFRESH_TOKEN`, `DSH_GITHUB_MCP_SETUP_ACCESS_EXPIRES_AT` and `DSH_GITHUB_MCP_SETUP_REFRESH_EXPIRES_AT`. They are used only to renew the access token through GitHub's `access_token` endpoint.
  - The access token is stored by DSH Connectors under its own reference rules, together with a profile connector row named `mcp-server-github-mcp`.
  - The plugin's `cordis.patch.yml` contains only the Host entry — no keys or tokens.
- **What it never does:** write secrets or tokens into logs, status responses, plugin details or page HTML; talk to a third-party server operated by this plugin; or read browser cookies.
- **OAuth state:** 256 random bits, single-use, expires after 10 minutes and is compared in constant time. A callback with the wrong state is rejected without tearing down the legitimate pending flow.
- **Token renewal:** when GitHub returns `expires_in` and `refresh_token`, the plugin refreshes the access token within five minutes of expiry (also after a DSH restart), saves rotated refresh tokens, and updates the Connector. If renewal is rejected or the refresh token expires, authorize again from the card. Upgrading from 1.0.1 or earlier requires one new authorization because older releases did not retain refresh tokens.
- **Disconnect:** the **Disconnect** action removes `mcp-server-github-mcp`, clears saved refresh state, and makes a best-effort call to GitHub to revoke that OAuth App token. A failed revocation never blocks local removal. To switch OAuth Apps later, edit and save the credentials again.

What the token can do depends on your GitHub account and your organization's OAuth App policy. If your organization requires SAML SSO or restricts OAuth Apps, you may need to grant SSO for the organization under GitHub **Settings → Applications**, or ask an administrator to allow your OAuth App.

## Troubleshooting

**GitHub rejects the Client ID or Client Secret after saving.**  
GitHub only validates them at token exchange. Copying errors (extra spaces, pasting the secret into the ID field, or a regenerated secret) are the usual cause. Generate a new secret in the OAuth App settings and update it in the card.

**It worked before, but now reports `credential expired`, `HTTP 401`, or “Connection could not be established”.**
Update the plugin to 1.0.2 or later and authorize once more from the card. Releases up to 1.0.1 did not save GitHub's refresh token, so the old access token cannot be renewed. If your OAuth App issues expiring user tokens, later expirations are renewed automatically; otherwise reauthorize whenever GitHub expires the token. Do not paste a new OAuth App secret unless you also intend to replace that app's credentials.

**Callback port 3334 is already in use.**  
Stop the process using it (for example an old `mcp-remote` bridge) and retry. The callback server only lives during authorization and is stopped on cancel, timeout or after the callback.

**Authorization reports a configuration write-lock timeout.**  
Installing, enabling, or toggling another plugin can briefly hold DSH's profile write lock. The plugin automatically retries saving the connector for about two minutes and shows “DSH is updating its configuration — retrying…” on the card. If it still times out, wait for the other plugin operation to finish and click **Retry authorization** or **Recheck**; you do not need to recreate the OAuth App.

**Another server is already named `github-mcp`.**  
Remove or rename that connector in DSH Connectors and retry. The plugin never silently overwrites an unrelated connector.

**Connected, but zero tools or verification failed.**  
Click **Recheck**. If it still fails, check GitHub **Settings → Applications** to confirm the OAuth App is still authorized and any SSO requirement is satisfied; confirm your account can access the repositories you expect; check whether your organization blocks OAuth Apps. Otherwise disconnect and authorize again.

**I still have an old `mcp-remote` setup.**  
This plugin uses the distinct server name `github-mcp`, so it does not require uninstalling the old bridge first. Running both may expose duplicate tools; once the plugin works, disable or remove the old bridge.

**Clean uninstall.**  
Click **Disconnect** in the card, or remove `github-mcp` in Connectors, then uninstall the plugin. Deleting the OAuth App on GitHub immediately invalidates its tokens; remove the connector in Connectors as well. Uninstalling the plugin alone does not delete the connector saved by DSH Connectors.

## Development and tests

There is no build step. `client.js` is a browser artifact loaded directly and `index.js` is the ESM Host entry.

```bash
node --check index.js
node --check client.js
node tests/oauth.test.mjs
node tests/host.test.mjs
```

Layout:

```
dsh-github-mcp-setup/
├─ index.js               Host routes, OAuth orchestration, connector save and probing
├─ lib/oauth.js           Zero-dependency GitHub OAuth requests and callback pages
├─ client.js              DSH Web client UI (designed and implemented by the apple-ui-designer sub-agent)
├─ icon.svg               Original icon
├─ cordis.patch.yml       DSH bundle patch
├─ package.json           DSH plugin manifest
├─ locale/                Chinese and English plugin metadata
├─ docs/                  Plugin detail page documents
├─ tests/                 OAuth helper and Host API lifecycle tests
└─ design/UI-NOTES.md     UI design notes
```

Built against the DSH `connectors`, `credentials`, `mcpManager` and `webServer` services and the `plugins.bundle.config` client slot. `engines.dsh` covers the verified `0.3.0-rc.2` and `0.4.0-rc.2` release lines; other DSH versions may differ in internal Remote or service interfaces.

## License

[MIT](./LICENSE) © 2026 yujjyy-yyh
