/**
 * Small, dependency-free GitHub OAuth App helpers.
 *
 * The plugin acts as a confidential OAuth client: the user supplies a Client ID
 * and Client Secret from their own GitHub OAuth App. The secret never leaves
 * the Host except in the server-to-server token exchange.
 */

export const MCP_URL = 'https://api.githubcopilot.com/mcp/'
export const AUTHORIZE_URL = 'https://github.com/login/oauth/authorize'
export const TOKEN_URL = 'https://github.com/login/oauth/access_token'
export const REVOKE_URL = 'https://api.github.com/applications'
export const DEFAULT_OAUTH_SCOPE = 'repo read:org read:user user:email'
export const DEFAULT_PORT = 3334
export const CALLBACK_PATH = '/oauth/callback'
export const USER_AGENT = 'dsh-github-mcp-setup'

/**
 * Build the browser authorization URL for a GitHub OAuth App.
 * @param {{ clientId: string, redirectUri: string, state: string, scope?: string }} options
 * @returns {string}
 */
export function buildAuthorizeUrl({ clientId, redirectUri, state, scope = DEFAULT_OAUTH_SCOPE }) {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    scope,
    state,
  })
  return `${AUTHORIZE_URL}?${params.toString()}`
}

function positiveSeconds(value) {
  const number = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : null
}

function tokenSet(data) {
  if (typeof data?.access_token !== 'string' || data.access_token.length === 0) {
    throw new Error('GitHub did not return an access token.')
  }
  return {
    accessToken: data.access_token,
    tokenType: typeof data.token_type === 'string' ? data.token_type : 'bearer',
    scope: typeof data.scope === 'string' ? data.scope : '',
    // GitHub OAuth Apps can be configured to expire user tokens. In that mode
    // the response also includes a rotating refresh token and both lifetimes.
    refreshToken: typeof data.refresh_token === 'string' && data.refresh_token.length > 0 ? data.refresh_token : null,
    expiresIn: positiveSeconds(data.expires_in),
    refreshTokenExpiresIn: positiveSeconds(data.refresh_token_expires_in),
  }
}

async function requestToken({ fetchImpl, body, failureLabel, networkAction }) {
  let response
  try {
    response = await fetchImpl(TOKEN_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'User-Agent': USER_AGENT,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    })
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    throw new Error(`Could not reach GitHub to ${networkAction}: ${detail}`)
  }

  const text = await response.text()
  let data
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error(`GitHub returned an unexpected response (HTTP ${response.status}).`)
  }

  if (!response.ok) {
    const reason = data?.error_description || data?.error || `HTTP ${response.status}`
    throw new Error(`GitHub rejected the ${failureLabel}: ${reason}`)
  }
  if (data?.error) {
    const reason = data.error_description || data.error
    throw new Error(`GitHub rejected the ${failureLabel}: ${reason}`)
  }
  return data
}

/**
 * Trade an authorization code for an access token and optional refresh token.
 * @param {{ fetchImpl?: typeof fetch, clientId: string, clientSecret: string, code: string, redirectUri: string }} options
 * @returns {Promise<{ accessToken: string, tokenType: string, scope: string, refreshToken: string | null, expiresIn: number | null, refreshTokenExpiresIn: number | null }>}
 */
export async function exchangeCode({ fetchImpl = globalThis.fetch, clientId, clientSecret, code, redirectUri }) {
  const data = await requestToken({
    fetchImpl,
    failureLabel: 'token exchange',
    networkAction: 'exchange the authorization code',
    body: {
      client_id: clientId,
      client_secret: clientSecret,
      code,
      redirect_uri: redirectUri,
    },
  })
  return tokenSet(data)
}

/**
 * Exchange a rotating refresh token for a new token set. GitHub refresh tokens
 * are single-use when rotation is enabled, so callers must persist the returned
 * refreshToken before doing any further I/O.
 * @param {{ fetchImpl?: typeof fetch, clientId: string, clientSecret: string, refreshToken: string }} options
 * @returns {Promise<{ accessToken: string, tokenType: string, scope: string, refreshToken: string | null, expiresIn: number | null, refreshTokenExpiresIn: number | null }>}
 */
export async function refreshAccessToken({ fetchImpl = globalThis.fetch, clientId, clientSecret, refreshToken }) {
  if (typeof refreshToken !== 'string' || refreshToken.length === 0) {
    throw new Error('GitHub refresh token is missing.')
  }
  const data = await requestToken({
    fetchImpl,
    failureLabel: 'token refresh',
    networkAction: 'refresh the access token',
    body: {
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    },
  })
  return tokenSet(data)
}

/**
 * Best-effort revocation of an OAuth App token. Returns false instead of throwing.
 * @param {{ fetchImpl?: typeof fetch, clientId: string, clientSecret: string, accessToken: string }} options
 * @returns {Promise<boolean>}
 */
export async function revokeToken({ fetchImpl = globalThis.fetch, clientId, clientSecret, accessToken }) {
  try {
    const basic = Buffer.from(`${clientId}:${clientSecret}`, 'utf8').toString('base64')
    const response = await fetchImpl(`${REVOKE_URL}/${encodeURIComponent(clientId)}/token`, {
      method: 'DELETE',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/json',
        'User-Agent': USER_AGENT,
        'X-GitHub-Api-Version': '2022-11-28',
      },
      body: JSON.stringify({ access_token: accessToken }),
      signal: AbortSignal.timeout(10_000),
    })
    return response.ok || response.status === 404
  } catch {
    return false
  }
}

/**
 * Escape text for interpolation into HTML.
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

/**
 * Render the small, dependency-free page shown in the OAuth callback tab.
 * @param {{ ok: boolean, title: string, message: string, detail?: string }} options
 * @returns {string}
 */
export function renderCallbackPage({ ok, title, message, detail }) {
  const color = ok ? '#248a3d' : '#d70015'
  const tint = ok ? 'rgba(52,199,89,.12)' : 'rgba(255,69,58,.12)'
  const icon = ok
    ? '<svg viewBox="0 0 48 48" width="46" height="46" aria-hidden="true"><path d="M14.5 24.5l6.2 6.2 12.8-13.4" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    : '<svg viewBox="0 0 48 48" width="46" height="46" aria-hidden="true"><path d="M16 16l16 16M32 16L16 32" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/></svg>'
  const detailHtml = detail ? `<p class="detail">${escapeHtml(detail)}</p>` : ''
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${escapeHtml(title)} · GitHub MCP Setup</title>
<style>
  :root { color-scheme: light dark; }
  * { box-sizing: border-box; }
  html, body { height: 100%; }
  body {
    margin: 0; display: grid; place-items: center; padding: 28px;
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Helvetica Neue", "Segoe UI", sans-serif;
    color: #1d1d1f; background: linear-gradient(160deg, #f5f5f7 0%, #eef3ff 100%);
    -webkit-font-smoothing: antialiased;
  }
  main {
    width: min(460px, 100%); background: rgba(255,255,255,.88); border: 1px solid rgba(0,0,0,.06);
    border-radius: 28px; padding: 44px 36px 38px; text-align: center;
    box-shadow: 0 24px 60px rgba(20,30,70,.10), 0 2px 6px rgba(20,30,70,.05);
  }
  .icon {
    width: 82px; height: 82px; margin: 0 auto 22px; border-radius: 50%;
    display: grid; place-items: center; color: ${color}; background: ${tint};
  }
  h1 { margin: 0 0 10px; font-size: 27px; line-height: 1.2; letter-spacing: -.02em; font-weight: 650; }
  p { margin: 0; color: #6e6e73; font-size: 15px; line-height: 1.65; }
  .detail {
    margin-top: 16px; padding: 11px 14px; border-radius: 12px; font-size: 13px;
    background: rgba(0,0,0,.04); color: #3a3a3c; overflow-wrap: anywhere; text-align: left;
  }
  .brand { margin-top: 26px; font-size: 12px; letter-spacing: .02em; color: #86868b; }
  @media (prefers-color-scheme: dark) {
    body { color: #f5f5f7; background: linear-gradient(160deg, #000 0%, #101624 100%); }
    main { background: rgba(28,28,30,.88); border-color: rgba(255,255,255,.09); box-shadow: 0 24px 60px rgba(0,0,0,.5); }
    p { color: #a1a1a6; }
    .detail { background: rgba(255,255,255,.07); color: #d1d1d6; }
  }
</style>
</head>
<body>
<main>
  <div class="icon">${icon}</div>
  <h1>${escapeHtml(title)}</h1>
  <p>${escapeHtml(message)}</p>
  ${detailHtml}
  <div class="brand">GitHub MCP Setup · DeepSeek Harness</div>
</main>
</body>
</html>`
}
