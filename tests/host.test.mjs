import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { apply, retryConnectorSave, isConnectorSaveRetryable } from '../index.js'

const BASE = '/dsh-github-mcp-setup/api'

function makeHarness() {
  const store = new Map()
  let revision = 'rev-1'
  let servers = []
  const mcp = { list: () => [], probe: async () => ({ ok: true, toolNames: ['get_me'], truncated: false }) }
  const credentials = {
    async resolve(ref) { return store.has(ref) ? { value: store.get(ref), source: 'file' } : undefined },
    async set(ref, value) { store.set(ref, value) },
    async unset(ref) { store.delete(ref) },
  }
  const connectors = {
    async* watchServers(signal) {
      if (signal?.aborted) return
      yield { available: true, revision, servers: structuredClone(servers) }
    },
    async saveServer(draft, _revision, existingId) {
      const tokenRef = draft.tokenRef || 'MCP_GITHUB_MCP_TOKEN'
      store.set(tokenRef, draft.token)
      const id = existingId || 'mcp-server-github-mcp'
      servers = [...servers.filter(row => row.id !== id), {
        id,
        name: draft.name,
        state: 'on',
        raw: { headers: { Authorization: `Bearer \${credential:${tokenRef}}` } },
        inherited: false,
      }]
      revision = `rev-saved-${Math.random()}`
    },
    async removeServer(id) { servers = servers.filter(row => row.id !== id); revision = `rev-${Math.random()}` },
    async setServerEnabled(id, enabled) { servers = servers.map(row => row.id === id ? { ...row, state: enabled ? 'on' : 'off' } : row); revision = `rev-${Math.random()}` },
  }
  const handlers = []
  const disposers = []
  const ctx = {
    logger: { info() {}, warn() {}, error() {} },
    credentials, connectors, mcpManager: mcp,
    webServer: { register(route) { handlers.push(route); return () => {} } },
    inject(deps, callback) { callback(ctx) },
    effect(fn) { const d = fn(); if (typeof d === 'function') disposers.push(d) },
  }
  apply(ctx)
  assert.equal(handlers.length, 1)
  assert.equal(handlers[0].kind, 'prefix')
  assert.equal(handlers[0].path, '/dsh-github-mcp-setup')
  return { handler: handlers[0].handler, store, dispose: () => disposers.forEach(d => d()), setServers: (s) => { servers = s; revision = `rev-${Math.random()}` }, mcp, connectors, credentials }
}

async function withServer(handler, fn) {
  const server = http.createServer(handler)
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  try {
    await fn(`http://127.0.0.1:${port}`)
  } finally {
    server.closeAllConnections?.()
    await new Promise(resolve => server.close(resolve))
  }
}

function post(base, route, body, headers = {}) {
  return fetch(`${base}${BASE}${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  })
}

async function getJson(response) {
  const data = await response.json()
  return { status: response.status, data }
}

test('host API: status, credential validation, no secret leakage, and same-origin guard', async () => {
  const h = makeHarness()
  try {
    await withServer(h.handler, async (base) => {
      const initial = await getJson(await fetch(`${base}${BASE}/status`))
      assert.equal(initial.status, 200)
      assert.equal(initial.data.ok, true)
      assert.equal(initial.data.serverName, 'github-mcp')
      assert.equal(initial.data.oauth.configured, false)
      assert.equal(initial.data.oauth.redirectUri, 'http://127.0.0.1:3334/oauth/callback')
      assert.equal(initial.data.connection.state, 'not-installed')
      assert.equal(initial.data.flow.state, 'idle')
      assert.equal(initial.data.tools.state, 'idle')

      const missing = await getJson(await post(base, '/credentials', { clientId: '', clientSecret: '' }))
      assert.equal(missing.status, 400)
      assert.match(missing.data.error, /Client ID is required/)

      const missingSecret = await getJson(await post(base, '/credentials', { clientId: 'Ov23liExample', clientSecret: '' }))
      assert.equal(missingSecret.status, 400)
      assert.match(missingSecret.data.error, /Client Secret is required/)

      const badType = await fetch(`${base}${BASE}/credentials`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: '{}' })
      assert.equal(badType.status, 415)

      const cross = await getJson(await post(base, '/credentials', { clientId: 'x', clientSecret: 'y' }, { Origin: 'https://evil.example' }))
      assert.equal(cross.status, 403)

      const saved = await getJson(await post(base, '/credentials', { clientId: ' Ov23liExample ', clientSecret: ' super-secret-value ' }))
      assert.equal(saved.status, 200)
      assert.equal(saved.data.ok, true)
      assert.equal(saved.data.status.oauth.configured, true)
      assert.equal(saved.data.status.oauth.clientId, 'Ov23liExample')
      assert.equal(saved.data.status.oauth.hasSecret, true)
      assert.equal(JSON.stringify(saved.data).includes('super-secret-value'), false)
      assert.equal(JSON.stringify(saved.data).includes('DSH_GITHUB_MCP_SETUP_CLIENT_SECRET'), false)

      // A blank secret keeps the stored one and can update the Client ID.
      const updated = await getJson(await post(base, '/credentials', { clientId: 'Ov23liSecond', clientSecret: '' }))
      assert.equal(updated.status, 200)
      assert.equal(updated.data.status.oauth.clientId, 'Ov23liSecond')
      assert.equal(updated.data.status.oauth.hasSecret, true)
      assert.equal(h.store.get('DSH_GITHUB_MCP_SETUP_CLIENT_SECRET'), 'super-secret-value')

      const notInstalledProbe = await getJson(await post(base, '/probe', {}))
      assert.equal(notInstalledProbe.status, 409)

      const unknown = await getJson(await fetch(`${base}${BASE}/nope`))
      assert.equal(unknown.status, 404)

      const wrongMethod = await getJson(await fetch(`${base}${BASE}/credentials`))
      assert.equal(wrongMethod.status, 405)
    })
  } finally {
    h.dispose()
  }
})

test('host API: authorization URL, one-time state guard, cancel, and cleanup', async () => {
  const h = makeHarness()
  try {
    await withServer(h.handler, async (base) => {
      await post(base, '/credentials', { clientId: 'Ov23liExample', clientSecret: 'super-secret-value' })
      const started = await getJson(await post(base, '/authorize', {}, { Origin: base }))
      assert.equal(started.status, 200)
      assert.equal(started.data.ok, true)
      const auth = new URL(started.data.authorizeUrl)
      assert.equal(auth.origin + auth.pathname, 'https://github.com/login/oauth/authorize')
      assert.equal(auth.searchParams.get('client_id'), 'Ov23liExample')
      assert.equal(auth.searchParams.get('redirect_uri'), 'http://127.0.0.1:3334/oauth/callback')
      assert.equal(auth.searchParams.get('scope'), 'repo read:org read:user user:email')
      assert.ok(auth.searchParams.get('state').length >= 32)
      assert.equal(started.data.authorizeUrl.includes('super-secret-value'), false)

      const status = await getJson(await fetch(`${base}${BASE}/status`))
      assert.equal(status.data.flow.state, 'waiting')
      assert.equal(status.data.flow.authorizeUrl, started.data.authorizeUrl)

      // Wrong state is rejected without consuming the legitimate pending flow.
      const forged = await fetch('http://127.0.0.1:3334/oauth/callback?code=evil&state=wrong-state')
      assert.equal(forged.status, 400)
      const stillWaiting = await getJson(await fetch(`${base}${BASE}/status`))
      assert.equal(stillWaiting.data.flow.state, 'waiting')

      // The user denying consent is a normal cancellation.
      const denied = await fetch(`http://127.0.0.1:3334/oauth/callback?error=access_denied&state=${encodeURIComponent(auth.searchParams.get('state'))}`)
      assert.equal(denied.status, 200)
      const html = await denied.text()
      assert.match(html, /授权已取消|Authorization cancelled/)
      await new Promise(r => setTimeout(r, 100))
      const cancelled = await getJson(await fetch(`${base}${BASE}/status`))
      assert.equal(cancelled.data.flow.state, 'cancelled')

      const restarted = await getJson(await post(base, '/authorize', {}))
      assert.equal(restarted.status, 200)
      const afterCancel = await getJson(await post(base, '/cancel', {}))
      assert.equal(afterCancel.data.status.flow.state, 'cancelled')
      assert.equal(afterCancel.data.status.flow.authorizeUrl, '')
      // The callback server was stopped, so the old callback URL is no longer served.
      await assert.rejects(() => fetch('http://127.0.0.1:3334/oauth/callback?state=x&code=y'))
    })
  } finally {
    h.dispose()
  }
})

test('host API: configured plugin reports a saved connection and probes tools without exposing tokens', async () => {
  const h = makeHarness()
  try {
    h.store.set('DSH_GITHUB_MCP_SETUP_CLIENT_ID', 'cid')
    h.store.set('DSH_GITHUB_MCP_SETUP_CLIENT_SECRET', 'csecret')
    h.setServers([{ id: 'mcp-server-github-mcp', name: 'github-mcp', state: 'on', raw: { headers: { Authorization: 'Bearer ${credential:GITHUB_MCP_TOKEN}' } }, inherited: false }])
    h.mcp.list = () => [{ name: 'github-mcp', configured: true, status: { state: 'connected', toolCount: 1, connectedAt: Date.now() } }]
    h.mcp.probe = async (name) => {
      assert.equal(name, 'github-mcp')
      return { ok: true, serverInfo: { name: 'github-mcp-server' }, toolNames: ['get_me', 'search_repositories'], truncated: false }
    }
    await withServer(h.handler, async (base) => {
      const first = await getJson(await fetch(`${base}${BASE}/status`))
      assert.equal(first.data.connection.installed, true)
      assert.equal(first.data.connection.state, 'connected')
      // The first status call starts the probe in the background.
      let status = first.data
      for (let i = 0; i < 40 && status.tools.state === 'loading'; i++) {
        await new Promise(r => setTimeout(r, 25))
        status = (await getJson(await fetch(`${base}${BASE}/status`))).data
      }
      assert.equal(status.tools.state, 'ready')
      assert.equal(status.tools.count, 2)
      assert.deepEqual(status.tools.names, ['get_me', 'search_repositories'])
      const probed = await getJson(await post(base, '/probe', {}))
      assert.equal(probed.status, 200)
      assert.equal(probed.data.status.tools.state, 'ready')
      assert.equal(JSON.stringify(probed.data).includes('csecret'), false)
    })
  } finally {
    h.dispose()
  }
})

test('host API: expiring OAuth tokens are stored, rotated before expiry, and rebound to the connector', async () => {
  const h = makeHarness()
  const realFetch = globalThis.fetch
  const tokenRequests = []
  let savedCount = 0
  const originalSave = h.connectors.saveServer
  h.connectors.saveServer = async (...args) => { savedCount += 1; return originalSave(...args) }
  h.mcp.list = () => savedCount > 0 ? [{ name: 'github-mcp', configured: true, status: { state: 'connected', toolCount: 1 } }] : []
  globalThis.fetch = async (url, init) => {
    if (String(url) === 'https://github.com/login/oauth/access_token') {
      const body = JSON.parse(init.body)
      tokenRequests.push(body)
      if (body.grant_type === 'refresh_token') {
        return new Response(JSON.stringify({
          access_token: 'ghu_access_2', token_type: 'bearer', scope: 'repo,read:org',
          refresh_token: 'ghr_refresh_2', expires_in: 28800, refresh_token_expires_in: 15897600,
        }), { status: 200, headers: { 'content-type': 'application/json' } })
      }
      return new Response(JSON.stringify({
        access_token: 'ghu_access_1', token_type: 'bearer', scope: 'repo,read:org',
        refresh_token: 'ghr_refresh_1', expires_in: 28800, refresh_token_expires_in: 15897600,
      }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    return realFetch(url, init)
  }
  try {
    await withServer(h.handler, async (base) => {
      await post(base, '/credentials', { clientId: 'cid', clientSecret: 'csecret' })
      const started = await getJson(await post(base, '/authorize', {}))
      const state = new URL(started.data.authorizeUrl).searchParams.get('state')
      const callback = await realFetch(`http://127.0.0.1:3334/oauth/callback?code=one-time-code&state=${encodeURIComponent(state)}`)
      assert.equal(callback.status, 200)

      let status
      for (let i = 0; i < 100; i++) {
        await new Promise(r => setTimeout(r, 25))
        status = (await getJson(await fetch(`${base}${BASE}/status`))).data
        if (status.flow.state === 'connected') break
      }
      assert.equal(status.flow.state, 'connected', JSON.stringify(status.flow))
      assert.equal(status.oauth.refreshable, true)
      assert.equal(tokenRequests.length, 1)
      assert.equal(h.store.get('MCP_GITHUB_MCP_TOKEN'), 'ghu_access_1')
      assert.equal(h.store.get('DSH_GITHUB_MCP_SETUP_REFRESH_TOKEN'), 'ghr_refresh_1')
      const initialExpiry = Number(h.store.get('DSH_GITHUB_MCP_SETUP_ACCESS_EXPIRES_AT'))
      assert.ok(initialExpiry > Date.now() + 28_000_000)
      assert.equal(JSON.stringify(status).includes('ghu_access_1'), false)
      assert.equal(JSON.stringify(status).includes('ghr_refresh_1'), false)

      // Simulate the access token entering the five-minute refresh window.
      h.store.set('DSH_GITHUB_MCP_SETUP_ACCESS_EXPIRES_AT', String(Date.now() - 1000))
      const refreshed = await getJson(await fetch(`${base}${BASE}/status`))
      assert.equal(refreshed.status, 200)
      assert.equal(refreshed.data.connection.state, 'connected')
      assert.equal(tokenRequests.length, 2)
      assert.equal(tokenRequests[1].grant_type, 'refresh_token')
      assert.equal(tokenRequests[1].refresh_token, 'ghr_refresh_1')
      assert.equal(h.store.get('MCP_GITHUB_MCP_TOKEN'), 'ghu_access_2')
      assert.equal(h.store.get('DSH_GITHUB_MCP_SETUP_REFRESH_TOKEN'), 'ghr_refresh_2')
      assert.ok(Number(h.store.get('DSH_GITHUB_MCP_SETUP_ACCESS_EXPIRES_AT')) > Date.now() + 28_000_000)
      assert.equal(JSON.stringify(refreshed.data).includes('ghu_access_2'), false)
      assert.equal(JSON.stringify(refreshed.data).includes('ghr_refresh_2'), false)
      assert.ok(savedCount >= 2)

      // Changing OAuth App credentials clears refresh material bound to the old app.
      await post(base, '/credentials', { clientId: 'cid-new', clientSecret: 'csecret-new' })
      assert.equal(h.store.has('DSH_GITHUB_MCP_SETUP_REFRESH_TOKEN'), false)
      assert.equal(h.store.has('DSH_GITHUB_MCP_SETUP_ACCESS_EXPIRES_AT'), false)
    })
  } finally {
    globalThis.fetch = realFetch
    h.dispose()
  }
})

test('connector save retry: rides out DSH profile lock timeouts and revision conflicts', async () => {
  let attempts = 0
  const waits = []
  const retries = []
  let clock = 1000
  const result = await retryConnectorSave(async () => {
    attempts += 1
    if (attempts === 1) throw Object.assign(new Error('github-mcp: atomic-write: timed out waiting for the writer lock at C:\\Users\\demo\\.dsh\\profiles\\desktop\\package.json.lock'), { code: 'connectors/refused' })
    if (attempts === 2) throw Object.assign(new Error('the server rows changed; read the servers again'), { code: 'connectors/conflict' })
    if (attempts === 3) throw new Error('github-mcp: timed out waiting for the writer lock')
    return { saved: 'yes' }
  }, {
    budgetMs: 130_000,
    maxDelayMs: 1500,
    now: () => clock,
    sleep: async (ms) => { waits.push(ms); clock += ms },
    onRetry: (attempt) => { retries.push(attempt) },
  })
  assert.deepEqual(result, { saved: 'yes' })
  assert.equal(attempts, 4)
  assert.deepEqual(retries, [1, 2, 3])
  assert.deepEqual(waits, [350, 560, 896])
})

test('connector save retry: does not retry validation refusals or expose secrets', async () => {
  assert.equal(isConnectorSaveRetryable(Object.assign(new Error('atomic-write: timed out waiting for the writer lock'), { code: 'connectors/refused' })), true)
  assert.equal(isConnectorSaveRetryable(Object.assign(new Error('the server rows changed; read the servers again'), { code: 'connectors/conflict' })), true)
  assert.equal(isConnectorSaveRetryable(new Error('the server cannot be saved: token-missing')), false)
  let attempts = 0
  await assert.rejects(() => retryConnectorSave(async () => {
    attempts += 1
    throw new Error('the server cannot be saved: url-invalid')
  }, { sleep: async () => { throw new Error('must not sleep') } }), /url-invalid/)
  assert.equal(attempts, 1)

  // Give up with an actionable message once the retry budget is spent.
  let clock = 0
  await assert.rejects(() => retryConnectorSave(async () => {
    clock += 70_000
    throw new Error('atomic-write: timed out waiting for the writer lock')
  }, {
    budgetMs: 130_000,
    now: () => clock,
    sleep: async () => {},
  }), /stayed locked for 140 seconds.*Wait for it to finish, then click Retry/s)
})
