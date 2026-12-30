/**
 * GitHub MCP Setup — Host half.
 *
 * Adds a same-origin JSON API behind the DSH web server. It performs a
 * confidential GitHub OAuth App authorization code flow on loopback, then asks
 * DSH's own Connectors service to save a Streamable HTTP MCP server with the
 * resulting bearer token. Tokens and the OAuth App secret never enter the
 * bundle's configuration file or any response body.
 */
import http from 'node:http'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import {
  CALLBACK_PATH,
  DEFAULT_OAUTH_SCOPE,
  DEFAULT_PORT,
  MCP_URL,
  buildAuthorizeUrl,
  exchangeCode,
  refreshAccessToken,
  renderCallbackPage,
  revokeToken,
} from './lib/oauth.js'

const PREFIX = '/dsh-github-mcp-setup'
const VERSION = '1.0.2'
const SERVER_NAME = 'github-mcp'
const SERVER_ROW_ID = `mcp-server-${SERVER_NAME}`
const CRED_CLIENT_ID = 'DSH_GITHUB_MCP_SETUP_CLIENT_ID'
const CRED_CLIENT_SECRET = 'DSH_GITHUB_MCP_SETUP_CLIENT_SECRET'
const CRED_REFRESH_TOKEN = 'DSH_GITHUB_MCP_SETUP_REFRESH_TOKEN'
const CRED_ACCESS_EXPIRES_AT = 'DSH_GITHUB_MCP_SETUP_ACCESS_EXPIRES_AT'
const CRED_REFRESH_EXPIRES_AT = 'DSH_GITHUB_MCP_SETUP_REFRESH_EXPIRES_AT'
// Refresh a little early so a slow network or a sleeping laptop cannot leave
// DSH holding an access token that expires between the timer and the save.
const TOKEN_REFRESH_SKEW_MS = 5 * 60 * 1000
const REFRESH_RETRY_INITIAL_MS = 60 * 1000
const REFRESH_RETRY_MAX_MS = 15 * 60 * 1000
const MAX_TIMER_MS = 2_147_483_647
const FLOW_TTL_MS = 10 * 60 * 1000
const MAX_BODY_BYTES = 32 * 1024
// DSH serializes profile edits with package.json.lock. ConfigEditor waits 2s
// for it, while another plugin operation (an install/toggle) can legitimately
// hold it for up to ~2 minutes. Keep retrying across that window instead of
// surfacing a transient lock timeout as a failed GitHub authorization.
const CONFIG_LOCK_RETRY_BUDGET_MS = 130 * 1000
const CONFIG_LOCK_RETRY_INITIAL_MS = 350
const CONFIG_LOCK_RETRY_MAX_MS = 1500

class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.name = 'HttpError'
    this.status = status
  }
}

function messageOf(error) {
  return error instanceof Error ? error.message : String(error)
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function isConnectorSaveRetryable(error) {
  const code = typeof error?.code === 'string' ? error.code : ''
  const message = messageOf(error)
  return code === 'FILE_LOCK_TIMEOUT'
    || code === 'connectors/conflict'
    || /atomic-write:|timed out waiting for the writer lock/i.test(message)
    || /connectors\/conflict|server rows changed; read the servers again/i.test(message)
}

/**
 * Retry an idempotent Connectors save when DSH's profile writer is busy.
 * Lock timeouts and row-revision conflicts are transient; validation errors
 * and other refusals are rethrown immediately.
 */
async function retryConnectorSave(attempt, options = {}) {
  const budgetMs = options.budgetMs ?? CONFIG_LOCK_RETRY_BUDGET_MS
  const wait = options.sleep ?? sleep
  const now = options.now ?? Date.now
  const initialDelay = options.initialDelayMs ?? CONFIG_LOCK_RETRY_INITIAL_MS
  const maxDelay = options.maxDelayMs ?? CONFIG_LOCK_RETRY_MAX_MS
  const startedAt = now()
  let delay = initialDelay
  for (let attemptNo = 1; ; attemptNo += 1) {
    try {
      return await attempt()
    } catch (error) {
      if (!isConnectorSaveRetryable(error)) throw error
      const elapsed = now() - startedAt
      if (elapsed >= budgetMs) {
        throw new Error(`DSH's profile configuration stayed locked for ${Math.round(elapsed / 1000)} seconds. Another plugin change may still be running. Wait for it to finish, then click Retry. (${messageOf(error)})`, { cause: error })
      }
      try {
        options.onRetry?.(attemptNo, error)
      } catch {
        // UI progress updates must never break the retry loop.
      }
      await wait(Math.min(delay, Math.max(0, budgetMs - elapsed)))
      delay = Math.min(maxDelay, Math.round(delay * 1.6))
    }
  }
}

function normalizeName(name) {
  return String(name).toLowerCase().replace(/[^a-z0-9]/g, '')
}

function sendJson(res, status, value) {
  if (res.writableEnded) return
  const body = JSON.stringify(value)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Length': Buffer.byteLength(body),
  })
  res.end(body)
}

function sendHtml(res, status, html) {
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    'Content-Length': Buffer.byteLength(html),
  })
  res.end(html)
}

async function readJsonBody(req) {
  const type = String(req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase()
  if (type !== 'application/json') throw new HttpError(415, 'Expected Content-Type: application/json.')
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY_BYTES) throw new HttpError(413, 'Request body is too large.')
    chunks.push(chunk)
  }
  if (size === 0) return {}
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error('not an object')
    return value
  } catch {
    throw new HttpError(400, 'Request body must be a JSON object.')
  }
}

function tokenRefFromRow(row) {
  try {
    const raw = row?.raw
    const headers = raw && typeof raw === 'object' ? raw.headers : undefined
    if (!headers || typeof headers !== 'object') return undefined
    const value = headers.Authorization ?? headers.authorization
    if (typeof value !== 'string') return undefined
    const match = /^\s*Bearer\s+\$\{credential:([^}]+)\}\s*$/.exec(value)
    return match ? match[1] : undefined
  } catch {
    return undefined
  }
}

/**
 * Mount the plugin on a Cordis client context.
 * @param {any} ctx
 */
export function apply(rootCtx) {
  // Services are only readable from the context that declared them in inject().
  // Helpers below close over this variable once the injected context arrives.
  let hostCtx = null
  const logger = rootCtx.logger ?? console
  const log = (level, ...args) => {
    try {
      if (typeof logger[level] === 'function') logger[level]('[github-mcp-setup]', ...args)
      else if (typeof logger.info === 'function') logger.info('[github-mcp-setup]', ...args)
    } catch {
      // Logging must never break the flow.
    }
  }

  const state = {
    disposed: false,
    flow: { state: 'idle', message: '', error: '', startedAt: null, authorizeUrl: '' },
    pending: null,
    callbackServer: null,
    tools: { state: 'idle', count: 0, names: [], truncated: false, message: '', serverName: null },
    probeInFlight: null,
    probeAbort: null,
    probeSeq: 0,
    redactions: new Set(),
    refreshTimer: null,
    refreshInFlight: null,
    refreshRetryAt: 0,
    refreshRetryDelayMs: REFRESH_RETRY_INITIAL_MS,
    refreshFailure: '',
    authGeneration: 0,
  }

  // Only the Host sees these values; they are redacted from every outward message.
  const addSensitive = (value) => {
    if (typeof value === 'string' && value.length >= 6) state.redactions.add(value)
  }
  const sanitize = (text) => {
    let out = String(text ?? '')
    for (const secret of state.redactions) {
      if (secret && out.includes(secret)) out = out.split(secret).join('••••••')
    }
    return out
  }

  function resetTools() {
    state.probeSeq += 1
    try {
      state.probeAbort?.abort()
    } catch {
      // ignore
    }
    state.probeAbort = null
    state.probeInFlight = null
    state.tools = { state: 'idle', count: 0, names: [], truncated: false, message: '', serverName: null }
  }

  function clearPending() {
    if (state.pending?.timer) clearTimeout(state.pending.timer)
    state.pending = null
  }

  function stopCallbackServer() {
    const server = state.callbackServer
    state.callbackServer = null
    if (!server) return
    try {
      server.closeAllConnections?.()
    } catch {
      // ignore
    }
    try {
      server.close()
    } catch {
      // ignore
    }
  }

  async function getConfig() {
    const id = await hostCtx.credentials.resolve(CRED_CLIENT_ID)
    const secret = await hostCtx.credentials.resolve(CRED_CLIENT_SECRET)
    const clientId = id?.value ?? ''
    const clientSecret = secret?.value ?? ''
    if (clientSecret) addSensitive(clientSecret)
    return { configured: Boolean(clientId && clientSecret), clientId, clientSecret }
  }

  async function readCredentialValue(ref) {
    try {
      const record = await hostCtx.credentials.resolve(ref)
      return typeof record?.value === 'string' ? record.value : ''
    } catch {
      return ''
    }
  }

  async function unsetCredential(ref) {
    try {
      if (typeof hostCtx.credentials.unset === 'function') await hostCtx.credentials.unset(ref)
    } catch {
      // A missing key is already in the desired state; a stale key only means
      // the next refresh attempt reports that GitHub authorization is needed.
    }
  }

  function clearRefreshTimer() {
    if (state.refreshTimer) clearTimeout(state.refreshTimer)
    state.refreshTimer = null
  }

  function armRefreshTimer(delayMs) {
    clearRefreshTimer()
    if (state.disposed || !Number.isFinite(delayMs)) return
    const delay = Math.max(1000, Math.min(Math.trunc(delayMs), MAX_TIMER_MS))
    const timer = setTimeout(() => {
      if (state.refreshTimer === timer) state.refreshTimer = null
      void maybeRefreshIfDue()
    }, delay)
    timer.unref?.()
    state.refreshTimer = timer
  }

  async function clearStoredRefresh() {
    clearRefreshTimer()
    await unsetCredential(CRED_REFRESH_TOKEN)
    await unsetCredential(CRED_ACCESS_EXPIRES_AT)
    await unsetCredential(CRED_REFRESH_EXPIRES_AT)
  }

  /**
   * Persist a GitHub token set in DSH's credential vault. The access token is
   * stored separately under the connector's tokenRef by Connectors.saveServer;
   * here we keep only the refresh material and expiry metadata.
   */
  async function storeTokenSet(tokens, { clearRefreshIfMissing = false } = {}) {
    if (tokens.refreshToken) {
      addSensitive(tokens.refreshToken)
      await hostCtx.credentials.set(CRED_REFRESH_TOKEN, tokens.refreshToken)
      if (tokens.refreshTokenExpiresIn) {
        await hostCtx.credentials.set(CRED_REFRESH_EXPIRES_AT, String(Date.now() + tokens.refreshTokenExpiresIn * 1000))
      } else {
        await unsetCredential(CRED_REFRESH_EXPIRES_AT)
      }
    } else if (clearRefreshIfMissing) {
      await unsetCredential(CRED_REFRESH_TOKEN)
      await unsetCredential(CRED_REFRESH_EXPIRES_AT)
    }

    let accessExpiresAt = 0
    if (tokens.expiresIn) {
      accessExpiresAt = Date.now() + tokens.expiresIn * 1000
      await hostCtx.credentials.set(CRED_ACCESS_EXPIRES_AT, String(accessExpiresAt))
    } else {
      // Classic GitHub OAuth App tokens do not expire. Do not schedule a
      // refresh for them; the user simply re-authorizes if GitHub revokes it.
      await unsetCredential(CRED_ACCESS_EXPIRES_AT)
    }
    return { accessExpiresAt }
  }

  const redirectUri = `http://127.0.0.1:${DEFAULT_PORT}${CALLBACK_PATH}`

  function callbackText(req) {
    const zh = /^zh/i.test(String(req.headers['accept-language'] ?? ''))
    if (zh) {
      return {
        okTitle: '授权成功',
        okMessage: 'GitHub 已授权。可以关闭此标签页，返回 DeepSeek Harness 查看连接状态。',
        deniedTitle: '授权已取消',
        deniedMessage: '你已取消 GitHub 授权，可以返回 DeepSeek Harness 重新尝试。',
        invalidTitle: '授权链接无效',
        invalidMessage: '此授权请求已过期或已被处理，请返回 DeepSeek Harness 重新发起授权。',
        failedTitle: '授权未完成',
        failedMessage: 'GitHub 未能完成授权，请返回 DeepSeek Harness 查看详情后重试。',
        deniedDetail: 'GitHub 返回：访问被拒绝。',
      }
    }
    return {
      okTitle: 'Authorization complete',
      okMessage: 'GitHub is authorized. You can close this tab and return to DeepSeek Harness to see the connection status.',
      deniedTitle: 'Authorization cancelled',
      deniedMessage: 'GitHub authorization was cancelled. Return to DeepSeek Harness to try again.',
      invalidTitle: 'This authorization link is no longer valid',
      invalidMessage: 'The request expired or was already handled. Return to DeepSeek Harness and start authorization again.',
      failedTitle: 'Authorization was not completed',
      failedMessage: 'GitHub could not complete the authorization. Return to DeepSeek Harness for details and try again.',
      deniedDetail: 'GitHub reported: access denied.',
    }
  }

  function failFlow(message) {
    state.flow = {
      state: 'error',
      message: '',
      error: sanitize(message),
      startedAt: state.flow.startedAt ?? Date.now(),
      authorizeUrl: '',
    }
  }

  function sameState(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string') return false
    const left = Buffer.from(a, 'utf8')
    const right = Buffer.from(b, 'utf8')
    return left.length === right.length && timingSafeEqual(left, right)
  }

  async function handleCallback(req, res) {
    const text = callbackText(req)
    try {
      if (req.method !== 'GET') {
        res.writeHead(405, { Allow: 'GET' })
        res.end()
        return
      }
      const url = new URL(req.url ?? '/', 'http://127.0.0.1')
      if (url.pathname !== CALLBACK_PATH) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
        res.end('Not found')
        return
      }

      const pending = state.pending
      const expiresAt = pending?.expiresAt ?? 0
      if (!pending || state.disposed || Date.now() > expiresAt) {
        // Consume an expired pending flow so the tab can report it cleanly.
        if (pending && state.pending === pending) {
          clearPending()
          setImmediate(stopCallbackServer)
          failFlow('The GitHub authorization request expired. Please start again.')
        }
        sendHtml(res, 400, renderCallbackPage({ ok: false, title: text.invalidTitle, message: text.invalidMessage }))
        return
      }
      if (!sameState(url.searchParams.get('state') ?? '', pending.state)) {
        // Never tear down a legitimate pending flow because of a forged callback.
        sendHtml(res, 400, renderCallbackPage({ ok: false, title: text.invalidTitle, message: text.invalidMessage }))
        return
      }

      const oauthError = url.searchParams.get('error')
      if (oauthError) {
        clearPending()
        const denied = oauthError === 'access_denied'
        if (denied) {
          state.flow = {
            state: 'cancelled',
            message: '',
            error: '',
            startedAt: null,
            authorizeUrl: '',
          }
        } else {
          const description = url.searchParams.get('error_description') || oauthError
          failFlow(`GitHub authorization failed: ${description}`)
        }
        const page = renderCallbackPage(denied
          ? { ok: false, title: text.deniedTitle, message: text.deniedMessage }
          : { ok: false, title: text.failedTitle, message: text.failedMessage, detail: description })
        res.writeHead(denied ? 200 : 400, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
        })
        res.end(page, () => stopCallbackServer())
        return
      }

      const code = url.searchParams.get('code')
      if (!code || code.length > 1024) {
        clearPending()
        failFlow('GitHub returned no authorization code. Please try again.')
        sendHtml(res, 400, renderCallbackPage({ ok: false, title: text.failedTitle, message: text.failedMessage }))
        setImmediate(stopCallbackServer)
        return
      }

      // Consume the one-time state before exchanging the code.
      clearPending()
      state.flow = {
        state: 'exchanging',
        message: 'Exchanging the authorization code…',
        error: '',
        startedAt: state.flow.startedAt ?? Date.now(),
        authorizeUrl: '',
      }
      const page = renderCallbackPage({ ok: true, title: text.okTitle, message: text.okMessage })
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      })
      res.end(page, () => {
        stopCallbackServer()
        setImmediate(() => { void completeAuthorization(code) })
      })
    } catch (error) {
      log('warn', 'callback failed:', sanitize(messageOf(error)))
      if (!res.headersSent) {
        sendHtml(res, 500, renderCallbackPage({ ok: false, title: text.failedTitle, message: text.failedMessage }))
      } else if (!res.writableEnded) {
        res.end()
      }
    }
  }

  async function ensureCallbackServer() {
    if (state.callbackServer?.listening) return
    const server = http.createServer((req, res) => { void handleCallback(req, res) })
    state.callbackServer = server
    await new Promise((resolve, reject) => {
      const onError = (error) => {
        server.off('listening', onListening)
        if (state.callbackServer === server) state.callbackServer = null
        try { server.close() } catch { /* ignore */ }
        if (error?.code === 'EADDRINUSE') {
          reject(new Error(`Callback port ${DEFAULT_PORT} is already in use. Close the app using it, then try again.`))
        } else if (error?.code === 'EACCES') {
          reject(new Error(`Permission was denied when opening callback port ${DEFAULT_PORT}.`))
        } else {
          reject(new Error(`Could not open callback server on 127.0.0.1:${DEFAULT_PORT}: ${messageOf(error)}`))
        }
      }
      const onListening = () => {
        server.off('error', onError)
        resolve()
      }
      server.once('error', onError)
      server.once('listening', onListening)
      server.listen(DEFAULT_PORT, '127.0.0.1')
    })
    server.on('error', (error) => {
      log('warn', 'callback server error:', sanitize(messageOf(error)))
    })
  }

  async function startAuthorization() {
    if (state.disposed) throw new HttpError(503, 'The plugin is stopping. Try again in a moment.')
    if (['exchanging', 'connecting', 'probing'].includes(state.flow.state)) {
      throw new HttpError(409, 'An authorization is already being completed. Wait for it to finish.')
    }
    const config = await getConfig()
    if (!config.configured) {
      throw new HttpError(400, 'Save your GitHub OAuth App Client ID and Client Secret first.')
    }

    if (state.pending || state.flow.state === 'waiting') {
      clearPending()
      stopCallbackServer()
    }

    const nonce = randomBytes(32).toString('base64url')
    const pending = { state: nonce, expiresAt: Date.now() + FLOW_TTL_MS, timer: null }
    state.pending = pending
    try {
      await ensureCallbackServer()
    } catch (error) {
      if (state.pending === pending) state.pending = null
      const message = sanitize(messageOf(error))
      failFlow(message)
      throw new HttpError(500, message)
    }
    if (state.disposed || state.pending !== pending) {
      stopCallbackServer()
      throw new HttpError(503, 'The authorization request was interrupted. Please try again.')
    }

    const authorizeUrl = buildAuthorizeUrl({
      clientId: config.clientId,
      redirectUri,
      state: nonce,
      scope: DEFAULT_OAUTH_SCOPE,
    })
    pending.timer = setTimeout(() => {
      if (state.pending !== pending) return
      clearPending()
      stopCallbackServer()
      if (state.flow.state === 'waiting') {
        failFlow('GitHub authorization timed out after 10 minutes. Please try again.')
      }
    }, FLOW_TTL_MS)
    pending.timer.unref?.()

    state.flow = {
      state: 'waiting',
      message: 'Waiting for GitHub authorization in the browser…',
      error: '',
      startedAt: Date.now(),
      authorizeUrl,
    }
    return authorizeUrl
  }

  async function readServersList() {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 5000)
    try {
      const stream = hostCtx.connectors.watchServers(controller.signal)
      const iterator = stream[Symbol.asyncIterator]()
      const first = await iterator.next()
      clearTimeout(timer)
      controller.abort()
      if (first.done) return { available: false, error: 'The Connectors list ended unexpectedly.' }
      return first.value
    } catch (error) {
      clearTimeout(timer)
      return { available: false, error: sanitize(messageOf(error)) }
    }
  }

  async function inspectConnection() {
    const list = await readServersList()
    const base = { installed: false, enabled: false, state: 'not-installed', error: '', serverName: SERVER_NAME }
    if (!list.available) {
      return { connection: { ...base, state: 'unknown', error: list.error || 'DSH Connectors are unavailable in this profile.' }, row: null, list }
    }
    const row = list.servers.find(server => server.id === SERVER_ROW_ID)
    if (!row) return { connection: base, row: null, list }
    if (row.state === 'off') return { connection: { ...base, installed: true, enabled: false, state: 'off' }, row, list }
    if (row.state === 'failed') {
      return { connection: { ...base, installed: true, enabled: true, state: 'failed', error: sanitize(row.error || 'The MCP server row failed to start.') }, row, list }
    }

    let managed
    try {
      managed = hostCtx.mcpManager.list().find(server => server.name === SERVER_NAME && server.configured)
    } catch (error) {
      return { connection: { ...base, installed: true, enabled: true, state: 'unknown', error: sanitize(messageOf(error)) }, row, list }
    }
    const connecting = { ...base, installed: true, enabled: true, state: 'connecting' }
    if (!managed) return { connection: connecting, row, list }
    const status = managed.status
    switch (status?.state) {
      case 'connected':
        return { connection: { ...base, installed: true, enabled: true, state: 'connected' }, row, list }
      case 'connecting':
      case 'reconnecting':
        return { connection: { ...connecting, error: sanitize(status.lastError || '') }, row, list }
      case 'disabled':
        return { connection: { ...base, installed: true, enabled: false, state: 'off' }, row, list }
      case 'failed': {
        let reason = 'The MCP connection stopped.'
        if (status.reason === 'load') reason = status.lastError || 'The MCP server failed to load.'
        else if (status.reason === 'cleanup') reason = status.result?.cleanupError || 'The MCP server could not confirm a clean disconnect.'
        else if (status.lastError) reason = status.lastError
        else if (status.reason === 'gave-up') reason = 'The MCP server gave up reconnecting.'
        return { connection: { ...base, installed: true, enabled: true, state: 'failed', error: sanitize(reason) }, row, list }
      }
      case 'closed':
        return { connection: { ...base, installed: true, enabled: true, state: 'failed', error: sanitize(status.result?.cleanupError || 'The MCP connection closed unexpectedly.') }, row, list }
      case 'waiting-credentials':
      case 'waiting-authorization':
        return { connection: { ...base, installed: true, enabled: true, state: 'failed', error: sanitize(status.lastError || 'The MCP server is waiting for credentials.') }, row, list }
      default:
        return { connection: connecting, row, list }
    }
  }

  async function upsertServer(token) {
    const list = await readServersList()
    if (!list.available) {
      throw new Error(list.error || 'DSH Connectors are not available in this profile, so the connection could not be saved.')
    }
    const existing = list.servers.find(server => server.id === SERVER_ROW_ID && server.name === SERVER_NAME)
    const sameIdDifferentName = list.servers.find(server => server.id === SERVER_ROW_ID && server.name !== SERVER_NAME)
    if (sameIdDifferentName) {
      throw new Error(`The connector id ${SERVER_ROW_ID} is already used by "${sameIdDifferentName.name}". Remove that connector first.`)
    }
    const taken = list.servers.find(server => server.id !== SERVER_ROW_ID && normalizeName(server.name) === normalizeName(SERVER_NAME))
    if (taken) {
      throw new Error(`Another MCP server is already named "${SERVER_NAME}". Remove or rename it in Connectors, then try again.`)
    }
    if (existing && existing.raw === undefined) {
      throw new Error('The existing github-mcp connector cannot be edited by this plugin. Remove it in Connectors, then try again.')
    }
    const tokenRef = existing ? tokenRefFromRow(existing) : undefined
    const draft = {
      name: SERVER_NAME,
      transport: 'streamable-http',
      url: MCP_URL,
      headers: [],
      command: '',
      args: [],
      env: [],
      cwd: '',
      auth: 'token',
      token,
      ...(tokenRef ? { tokenRef } : {}),
      clientId: '',
      scope: '',
    }
    await hostCtx.connectors.saveServer(draft, list.revision, existing?.id)

    // A connector switched off by the user stays off after an edit; re-enable ours.
    const after = await readServersList()
    if (after.available) {
      const row = after.servers.find(server => server.id === SERVER_ROW_ID && server.name === SERVER_NAME)
      if (row && row.state === 'off') {
        await hostCtx.connectors.setServerEnabled(SERVER_ROW_ID, true, after.revision)
      }
    }
  }

  async function waitForConnection(timeoutMs) {
    const deadline = Date.now() + timeoutMs
    let lastState = 'not-installed'
    while (Date.now() < deadline && !state.disposed) {
      const { connection } = await inspectConnection()
      lastState = connection.state
      if (connection.state === 'connected') return { ok: true }
      if (connection.state === 'failed') return { ok: false, error: connection.error || 'The MCP server failed to start.' }
      if (connection.state === 'off' || connection.state === 'not-installed') {
        return { ok: false, error: connection.state === 'off'
          ? 'The GitHub MCP connector is switched off. Enable it in Connectors or authorize again.'
          : 'The GitHub MCP connector was not found after saving. Check Connectors and try again.' }
      }
      await sleep(600)
    }
    return { ok: false, error: `Timed out waiting for the GitHub MCP server to connect (last state: ${lastState}).` }
  }

  /**
   * Rotate the refresh token and rebind the DSH connector to the new access
   * token. GitHub refresh tokens are single-use when rotation is enabled: the
   * returned token set is persisted before the connector is updated.
   */
  async function refreshOAuthTokenSet() {
    if (state.refreshInFlight) return state.refreshInFlight
    const run = (async () => {
      const generation = state.authGeneration
      const config = await getConfig()
      if (!config.configured) {
        throw new Error('GitHub OAuth App credentials are missing. Save them and authorize again.')
      }
      const refreshToken = await readCredentialValue(CRED_REFRESH_TOKEN)
      if (!refreshToken) {
        await unsetCredential(CRED_ACCESS_EXPIRES_AT)
        throw new Error('GitHub authorization has expired and no refresh token is available. Click “Authorize with GitHub” again.')
      }
      addSensitive(refreshToken)
      const refreshExpiresAt = Number(await readCredentialValue(CRED_REFRESH_EXPIRES_AT))
      if (Number.isFinite(refreshExpiresAt) && refreshExpiresAt > 0 && Date.now() >= refreshExpiresAt) {
        await clearStoredRefresh()
        throw new Error('GitHub refresh token has expired. Click “Authorize with GitHub” again.')
      }

      const tokens = await refreshAccessToken({
        clientId: config.clientId,
        clientSecret: config.clientSecret,
        refreshToken,
      })
      addSensitive(tokens.accessToken)
      if (tokens.refreshToken) addSensitive(tokens.refreshToken)
      if (state.disposed || generation !== state.authGeneration) return false

      // Persist the rotated refresh token first. If a later step fails, the old
      // refresh token may already have been invalidated by GitHub.
      const { accessExpiresAt } = await storeTokenSet(tokens, { clearRefreshIfMissing: false })
      if (state.disposed || generation !== state.authGeneration) return false
      await retryConnectorSave(() => upsertServer(tokens.accessToken), {
        onRetry(attemptNo, error) {
          if (state.disposed) return
          log('info', `connector update waiting for the DSH profile lock (attempt ${attemptNo}):`, sanitize(messageOf(error)))
        },
      })
      if (state.disposed || generation !== state.authGeneration) return false

      resetTools()
      state.refreshFailure = ''
      state.refreshRetryAt = 0
      state.refreshRetryDelayMs = REFRESH_RETRY_INITIAL_MS
      if (accessExpiresAt) armRefreshTimer(accessExpiresAt - TOKEN_REFRESH_SKEW_MS - Date.now())
      else clearRefreshTimer()
      state.flow = {
        state: 'connected',
        message: 'GitHub access token refreshed automatically.',
        error: '',
        startedAt: state.flow.startedAt ?? Date.now(),
        authorizeUrl: '',
      }
      log('info', 'GitHub access token refreshed automatically.')
      return true
    })()
    state.refreshInFlight = run
    try {
      return await run
    } finally {
      if (state.refreshInFlight === run) state.refreshInFlight = null
    }
  }

  /**
   * Refresh only when the stored access-token expiry says we are within the
   * safety window. Classic non-expiring OAuth tokens have no expiry metadata
   * and are left alone.
   */
  async function maybeRefreshIfDue() {
    if (state.disposed) return false
    if (['waiting', 'exchanging', 'connecting', 'probing'].includes(state.flow.state)) {
      // Do not race an interactive authorization or its initial connection.
      armRefreshTimer(15_000)
      return false
    }
    const expiresAt = Number(await readCredentialValue(CRED_ACCESS_EXPIRES_AT))
    if (!Number.isFinite(expiresAt) || expiresAt <= 0) return false
    if (Date.now() < expiresAt - TOKEN_REFRESH_SKEW_MS) {
      armRefreshTimer(expiresAt - TOKEN_REFRESH_SKEW_MS - Date.now())
      return false
    }
    if (Date.now() < state.refreshRetryAt) {
      armRefreshTimer(state.refreshRetryAt - Date.now())
      return false
    }
    if (state.refreshInFlight) {
      try { await state.refreshInFlight } catch { /* reported by its caller */ }
      return false
    }
    try {
      return await refreshOAuthTokenSet()
    } catch (error) {
      if (state.disposed) return false
      const message = sanitize(messageOf(error))
      state.refreshFailure = message
      log('warn', 'automatic token refresh failed:', message)
      const delay = state.refreshRetryDelayMs
      state.refreshRetryDelayMs = Math.min(REFRESH_RETRY_MAX_MS, delay * 2)
      state.refreshRetryAt = Date.now() + delay
      armRefreshTimer(delay)
      return false
    }
  }

  async function completeAuthorization(code) {
    let generation = state.authGeneration
    try {
      const config = await getConfig()
      if (!config.configured) throw new Error('The OAuth App credentials were removed before authorization finished.')
      generation = ++state.authGeneration
      clearRefreshTimer()
      const token = await exchangeCode({
        clientId: config.clientId,
        clientSecret: config.clientSecret,
        code,
        redirectUri,
      })
      addSensitive(token.accessToken)
      if (token.refreshToken) addSensitive(token.refreshToken)
      if (state.disposed || generation !== state.authGeneration) return
      const { accessExpiresAt } = await storeTokenSet(token, { clearRefreshIfMissing: true })
      state.refreshFailure = ''
      state.refreshRetryAt = 0
      state.refreshRetryDelayMs = REFRESH_RETRY_INITIAL_MS
      if (accessExpiresAt) armRefreshTimer(accessExpiresAt - TOKEN_REFRESH_SKEW_MS - Date.now())
      else clearRefreshTimer()

      if (state.disposed || generation !== state.authGeneration) return
      state.flow = {
        state: 'connecting',
        message: 'Saving the GitHub connection…',
        error: '',
        startedAt: state.flow.startedAt ?? Date.now(),
        authorizeUrl: '',
      }
      await retryConnectorSave(() => upsertServer(token.accessToken), {
        onRetry(attemptNo, error) {
          if (state.disposed) return
          log('info', `connector save waiting for the DSH profile lock (attempt ${attemptNo}):`, sanitize(messageOf(error)))
          if (state.flow.state === 'connecting') {
            state.flow = {
              ...state.flow,
              retrying: true,
              message: 'Waiting for DSH to finish updating its configuration…',
              error: '',
              authorizeUrl: '',
            }
          }
        },
      })
      if (state.disposed || generation !== state.authGeneration) return
      state.flow = {
        state: 'probing',
        message: 'Verifying GitHub tools…',
        error: '',
        startedAt: state.flow.startedAt ?? Date.now(),
        authorizeUrl: '',
      }
      const connected = await waitForConnection(45_000)
      if (!connected.ok) throw new Error(connected.error)
      await ensureProbe({ force: true })
      if (state.disposed || generation !== state.authGeneration) return
      if (state.tools.state === 'ready') {
        state.flow = {
          state: 'connected',
          message: `Connected. ${state.tools.count} GitHub tool${state.tools.count === 1 ? '' : 's'} available.`,
          error: '',
          startedAt: state.flow.startedAt ?? Date.now(),
          authorizeUrl: '',
        }
      } else {
        // The transport is connected even if the one-shot probe could not list tools.
        state.flow = {
          state: 'connected',
          message: 'GitHub is connected.',
          error: '',
          startedAt: state.flow.startedAt ?? Date.now(),
          authorizeUrl: '',
        }
      }
    } catch (error) {
      if (state.disposed || generation !== state.authGeneration) return
      const message = sanitize(messageOf(error))
      failFlow(message)
      log('warn', 'authorization did not complete:', message)
    }
  }

  async function ensureProbe({ force = false } = {}) {
    if (state.probeInFlight) return state.probeInFlight
    if (!force && state.tools.state !== 'idle') return
    const seq = ++state.probeSeq
    const controller = new AbortController()
    state.probeAbort = controller
    state.tools = { state: 'loading', count: 0, names: [], truncated: false, message: '', serverName: SERVER_NAME }
    const run = (async () => {
      try {
        const result = await hostCtx.mcpManager.probe(SERVER_NAME, { timeoutMs: 15_000, signal: controller.signal })
        if (seq !== state.probeSeq || state.disposed) return
        if (result.ok) {
          state.tools = {
            state: 'ready',
            count: result.toolNames.length,
            names: result.toolNames.slice(0, 60),
            truncated: Boolean(result.truncated),
            message: '',
            serverName: SERVER_NAME,
          }
        } else {
          state.tools = {
            state: 'error',
            count: 0,
            names: [],
            truncated: false,
            message: sanitize(result.message || 'The GitHub MCP server did not list its tools.'),
            serverName: SERVER_NAME,
          }
        }
      } catch (error) {
        if (seq !== state.probeSeq || state.disposed) return
        state.tools = {
          state: 'error',
          count: 0,
          names: [],
          truncated: false,
          message: sanitize(messageOf(error)),
          serverName: SERVER_NAME,
        }
      } finally {
        if (state.probeAbort === controller) state.probeAbort = null
        if (state.probeInFlight === run) state.probeInFlight = null
      }
    })()
    state.probeInFlight = run
    return run
  }

  async function buildStatus() {
    // If DSH was asleep or restarted near token expiry, refresh before
    // inspecting the connector so a stale bearer token is replaced promptly.
    try { await maybeRefreshIfDue() } catch (error) { log('warn', 'token refresh check failed:', sanitize(messageOf(error))) }
    const config = await getConfig()
    const { connection } = await inspectConnection()
    if (connection.state === 'connected') {
      if (state.tools.serverName !== SERVER_NAME || state.tools.state === 'idle') {
        // Kick off verification in the background; the client polls for its result.
        void ensureProbe().catch(() => {})
      }
    } else if (state.tools.state !== 'idle') {
      resetTools()
    }

    // If the waiting state lost its pending request, do not report a phantom wait.
    if (state.flow.state === 'waiting' && !state.pending) {
      failFlow('The authorization request was interrupted. Please try again.')
    }

    return {
      ok: true,
      version: VERSION,
      mcpUrl: MCP_URL,
      serverName: SERVER_NAME,
      oauth: {
        configured: config.configured,
        clientId: config.clientId,
        hasSecret: Boolean(config.clientSecret),
        refreshable: Boolean(await readCredentialValue(CRED_REFRESH_TOKEN)),
        redirectUri,
        port: DEFAULT_PORT,
      },
      flow: {
        state: state.flow.state,
        message: sanitize(state.flow.message || ''),
        error: sanitize(state.flow.error || ''),
        retrying: Boolean(state.flow.retrying),
        startedAt: state.flow.startedAt ?? null,
        authorizeUrl: ['waiting'].includes(state.flow.state) ? (state.flow.authorizeUrl || '') : '',
      },
      connection: {
        installed: connection.installed,
        enabled: connection.enabled,
        state: connection.state,
        error: sanitize(connection.error || ''),
        serverName: SERVER_NAME,
      },
      tools: {
        state: state.tools.state,
        count: state.tools.count,
        names: state.tools.names,
        truncated: state.tools.truncated,
        message: sanitize(state.tools.message || ''),
      },
    }
  }

  async function saveCredentials(body) {
    if (['exchanging', 'connecting', 'probing'].includes(state.flow.state)) {
      throw new HttpError(409, 'An authorization is being completed. Wait for it to finish before changing credentials.')
    }
    const clientId = typeof body.clientId === 'string' ? body.clientId.trim() : ''
    const clientSecret = typeof body.clientSecret === 'string' ? body.clientSecret.trim() : ''
    if (!clientId) throw new HttpError(400, 'Client ID is required.')
    if (clientId.length > 256 || /[\s\u0000-\u001f]/.test(clientId)) {
      throw new HttpError(400, 'The Client ID does not look valid. Paste the value shown on your GitHub OAuth App page.')
    }
    if (clientSecret && (clientSecret.length > 512 || /[\s\u0000-\u001f]/.test(clientSecret))) {
      throw new HttpError(400, 'The Client Secret does not look valid. Paste the generated secret without spaces or line breaks.')
    }
    const existing = await getConfig()
    if (!clientSecret && !existing.clientSecret) throw new HttpError(400, 'Client Secret is required.')
    if (existing.clientId !== clientId || (clientSecret && clientSecret !== existing.clientSecret)) {
      // Refresh tokens are bound to the OAuth App that issued them. Changing
      // the Client ID or Secret invalidates them; the user re-authorizes.
      state.authGeneration += 1
      await clearStoredRefresh()
      state.refreshRetryAt = 0
      state.refreshFailure = ''
      state.refreshRetryDelayMs = REFRESH_RETRY_INITIAL_MS
      if (state.pending || state.flow.state === 'waiting') {
        clearPending()
        stopCallbackServer()
        state.flow = { state: 'idle', message: '', error: '', startedAt: null, authorizeUrl: '' }
      } else if (state.flow.state === 'error' || state.flow.state === 'connected' || state.flow.state === 'cancelled') {
        if (state.flow.state !== 'connected') {
          state.flow = { state: 'idle', message: '', error: '', startedAt: null, authorizeUrl: '' }
        }
      }
    }
    await hostCtx.credentials.set(CRED_CLIENT_ID, clientId)
    if (clientSecret) {
      addSensitive(clientSecret)
      await hostCtx.credentials.set(CRED_CLIENT_SECRET, clientSecret)
    }
    return buildStatus()
  }

  async function cancelAuthorization() {
    if (state.flow.state === 'waiting' || state.pending) {
      clearPending()
      stopCallbackServer()
      state.flow = { state: 'cancelled', message: '', error: '', startedAt: null, authorizeUrl: '' }
    }
    return buildStatus()
  }

  async function probeNow() {
    const { connection } = await inspectConnection()
    if (connection.state === 'not-installed') throw new HttpError(409, 'GitHub MCP is not connected yet.')
    if (connection.state === 'off') throw new HttpError(409, 'The GitHub MCP connector is switched off.')
    await ensureProbe({ force: true })
    return buildStatus()
  }

  async function disconnect() {
    state.authGeneration += 1
    await clearStoredRefresh()
    state.refreshRetryAt = 0
    state.refreshFailure = ''
    state.refreshRetryDelayMs = REFRESH_RETRY_INITIAL_MS
    clearPending()
    stopCallbackServer()
    resetTools()
    const { row, list } = await inspectConnection()
    let token
    let config
    try {
      config = await getConfig()
    } catch {
      config = { configured: false }
    }
    if (row) {
      if (!list.available) throw new HttpError(503, list.error || 'DSH Connectors are unavailable.')
      const ref = tokenRefFromRow(row)
      if (ref) {
        try {
          token = (await hostCtx.credentials.resolve(ref))?.value
          if (token) addSensitive(token)
        } catch {
          // Token could already be gone; local removal is still what matters.
        }
      }
      if (row.inherited) {
        await hostCtx.connectors.setServerEnabled(SERVER_ROW_ID, false, list.revision)
      } else {
        await hostCtx.connectors.removeServer(SERVER_ROW_ID, list.revision)
      }
    }
    state.flow = { state: 'idle', message: '', error: '', startedAt: null, authorizeUrl: '' }
    if (token && config?.configured) {
      // Local removal already succeeded; revocation is best-effort and does not block the response.
      void revokeToken({ clientId: config.clientId, clientSecret: config.clientSecret, accessToken: token }).catch(() => {})
    }
    return buildStatus()
  }

  async function handleApi(req, res, pathname) {
    const route = pathname.slice(`${PREFIX}/api`.length)
    const method = req.method ?? 'GET'
    if (route === '/status') {
      if (method !== 'GET') throw new HttpError(405, 'Method not allowed.')
      sendJson(res, 200, await buildStatus())
      return
    }

    if (!['/credentials', '/authorize', '/cancel', '/probe', '/disconnect'].includes(route)) {
      throw new HttpError(404, 'Not found.')
    }
    if (method !== 'POST') throw new HttpError(405, 'Method not allowed.')

    // Same-origin guard for browser callers. Non-browser local clients send no Origin.
    const origin = req.headers.origin
    if (typeof origin === 'string' && origin.length > 0) {
      let host
      try { host = new URL(origin).host } catch { host = '' }
      if (!host || host !== req.headers.host) throw new HttpError(403, 'Cross-origin requests are not allowed.')
    }
    const body = await readJsonBody(req)

    switch (route) {
      case '/credentials':
        sendJson(res, 200, { ok: true, status: await saveCredentials(body) })
        return
      case '/authorize': {
        const authorizeUrl = await startAuthorization()
        sendJson(res, 200, { ok: true, authorizeUrl })
        return
      }
      case '/cancel':
        sendJson(res, 200, { ok: true, status: await cancelAuthorization() })
        return
      case '/probe':
        sendJson(res, 200, { ok: true, status: await probeNow() })
        return
      case '/disconnect':
        sendJson(res, 200, { ok: true, status: await disconnect() })
        return
    }
  }

  async function handleRequest(req, res) {
    try {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1')
      const pathname = url.pathname
      if (!pathname.startsWith(PREFIX)) {
        sendJson(res, 404, { ok: false, error: 'Not found.' })
        return
      }
      const sub = pathname.slice(PREFIX.length)
      if (sub.startsWith('/api/')) {
        await handleApi(req, res, pathname)
        return
      }
      sendJson(res, 404, { ok: false, error: 'Not found.' })
    } catch (error) {
      const status = error instanceof HttpError ? error.status : 500
      const message = sanitize(messageOf(error))
      if (status >= 500) log('warn', 'request failed:', message)
      if (!res.headersSent) {
        sendJson(res, status, { ok: false, error: status === 500 && !(error instanceof HttpError) ? `Unexpected plugin error: ${message}` : message })
      } else if (!res.writableEnded) {
        res.end()
      }
    }
  }

  rootCtx.inject(['webServer', 'connectors', 'credentials', 'mcpManager'], (injectedCtx) => {
    hostCtx = injectedCtx
    hostCtx.effect(() => {
      const dispose = hostCtx.webServer.register({
        kind: 'prefix',
        path: PREFIX,
        handler: handleRequest,
      })
      // Resume automatic refresh after a DSH restart. This is a no-op for
      // classic non-expiring tokens (there is no expiry metadata).
      void maybeRefreshIfDue()
      return () => {
        state.disposed = true
        state.authGeneration += 1
        clearRefreshTimer()
        clearPending()
        stopCallbackServer()
        resetTools()
        try { dispose?.() } catch { /* ignore */ }
      }
    }, 'github-mcp-setup: routes')
  })
}

export { retryConnectorSave, isConnectorSaveRetryable }

export default { name: 'dsh-github-mcp-setup', apply }
