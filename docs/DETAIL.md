## GitHub MCP setup

Authorize GitHub from the plugin detail page and make GitHub available to your DSH agent as an MCP server.

### Where to find it

After installing, open **Settings → Plugins → GitHub MCP setup**. The detail page renders a three-step setup card. There is no JSON or YAML to edit and no `mcp-remote` to install.

### Three steps

1. **Create an OAuth App once.** Open [GitHub OAuth Apps](https://github.com/settings/applications/new). Application name and Homepage URL can be anything; the **Authorization callback URL must be** `http://127.0.0.1:3334/oauth/callback` (copy it from the card). Register the app, copy its Client ID and generate a Client Secret.
2. **Save credentials.** Paste the Client ID and Client Secret into the card and choose **Save and continue**. They go to your local DSH credential store; afterwards only a masked Client ID is shown. Choose **Edit** to rotate them; leaving the secret blank keeps the stored value.
3. **Authorize and wait.** Choose **Authorize with GitHub**, approve in the new tab, then return to DSH after “Authorization complete”. The card polls through waiting, token exchange, connector save and tool verification, then shows **GitHub is connected** with the number of available tools.

Requested scopes are `repo read:org read:user user:email`. Newly authorized tools are loaded by DSH for subsequent conversations; start a new conversation if the tools do not show up in the current one.

### What it changes

- Adds the MCP connector row `id: mcp-server-github-mcp`, `serverName: github-mcp`, transport Streamable HTTP, URL `https://api.githubcopilot.com/mcp/`, bearer-token authentication.
- Stores `DSH_GITHUB_MCP_SETUP_CLIENT_ID` and `DSH_GITHUB_MCP_SETUP_CLIENT_SECRET` in the DSH credential store; the GitHub access token is stored by DSH Connectors under its own reference. When GitHub issues a refresh token and expiry, they are kept locally so the access token can be renewed before expiry and the Connector updated without asking you to sign in again.
- The bundle has no configuration of its own, does not modify other plugins and never silently overwrites an existing connector with the same name.

### Data, network and risks

- The authorization code, Client Secret and access token are only exchanged with GitHub (`github.com` / `api.githubcopilot.com`). DSH then connects directly to `https://api.githubcopilot.com/mcp/` with your token. What can be read or changed depends on granted scopes, your account and organization policy. Tool calls are executed by the GitHub MCP server; this plugin does not proxy, forward or record them.
- Secrets are stored only in the local DSH credential store and never appear in plugin config, status responses, logs or page HTML. OAuth state is random, single-use and expires after 10 minutes.
- If you upgrade from 1.0.1 or earlier, authorize once from the updated card: older versions discarded the refresh token, so the already-expired access token cannot be renewed. Disconnecting or changing the OAuth App credentials clears the stored refresh state.
- The callback is fixed to loopback `127.0.0.1:3334`. That port listens only during authorization and closes on cancel, timeout or completion. If the browser and DSH are on different machines, forward the port yourself.
- Organizations that enforce SAML SSO or restrict OAuth Apps may require approving the OAuth App on GitHub. Authorization can succeed while tool calls remain restricted until that is done.

### Disconnect and disable

- **Disconnect** in the card removes the `github-mcp` connector and makes a best-effort GitHub API call to revoke the OAuth App token; failed revocation never blocks local removal.
- Disabling the plugin alone leaves the saved `github-mcp` connector in place. Disconnect in the card or remove it in DSH Connectors.
- Uninstalling the plugin does not delete the connector saved by DSH Connectors. Disconnect first, or remove `github-mcp` in Connectors afterwards.

### Limitations and troubleshooting

- One managed connection named `github-mcp` per DSH installation; callback port 3334 is currently fixed.
- “GitHub rejected the Client ID/Secret”: GitHub validates at token exchange. Re-copy the values or regenerate the secret.
- “Port 3334 already in use”: stop the process using it (for example an old `mcp-remote` bridge) and retry.
- “credential expired” or HTTP 401 after it previously worked: update to 1.0.2+, open the plugin card and authorize again once. Later tokens that carry a refresh token are renewed automatically.
- Connected but verification fails: choose **Recheck**, confirm the OAuth App is still authorized, organization policy allows it and your account can access the expected repositories; otherwise disconnect and authorize again.
- Full guide: [README.md](https://github.com/yujjyy-yyh/dsh-github-mcp-setup/blob/main/README.md).
