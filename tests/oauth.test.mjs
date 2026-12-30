import test from 'node:test'
import assert from 'node:assert/strict'
import {
  CALLBACK_PATH,
  DEFAULT_OAUTH_SCOPE,
  DEFAULT_PORT,
  MCP_URL,
  buildAuthorizeUrl,
  escapeHtml,
  exchangeCode,
  refreshAccessToken,
  renderCallbackPage,
  revokeToken,
} from '../lib/oauth.js'

test('buildAuthorizeUrl uses GitHub OAuth App endpoint and loopback callback', () => {
  const url = new URL(buildAuthorizeUrl({
    clientId: 'Ov23liExample',
    redirectUri: `http://127.0.0.1:${DEFAULT_PORT}${CALLBACK_PATH}`,
    state: 'nonce value',
  }))
  assert.equal(url.origin + url.pathname, 'https://github.com/login/oauth/authorize')
  assert.equal(url.searchParams.get('client_id'), 'Ov23liExample')
  assert.equal(url.searchParams.get('redirect_uri'), 'http://127.0.0.1:3334/oauth/callback')
  assert.equal(url.searchParams.get('scope'), DEFAULT_OAUTH_SCOPE)
  assert.equal(url.searchParams.get('state'), 'nonce value')
  assert.equal(url.searchParams.has('client_secret'), false)
})

test('exchangeCode posts the confidential exchange body and returns token details', async () => {
  let captured
  const fakeFetch = async (url, init) => {
    captured = { url, init }
    return new Response(JSON.stringify({ access_token: 'gho_test_token', token_type: 'bearer', scope: 'repo,read:org' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    })
  }
  const result = await exchangeCode({
    fetchImpl: fakeFetch,
    clientId: 'client-id',
    clientSecret: 'client-secret',
    code: 'one-time-code',
    redirectUri: 'http://127.0.0.1:3334/oauth/callback',
  })
  assert.equal(captured.url, 'https://github.com/login/oauth/access_token')
  assert.equal(captured.init.method, 'POST')
  assert.equal(captured.init.headers.Accept, 'application/json')
  assert.deepEqual(JSON.parse(captured.init.body), {
    client_id: 'client-id',
    client_secret: 'client-secret',
    code: 'one-time-code',
    redirect_uri: 'http://127.0.0.1:3334/oauth/callback',
  })
  assert.equal(result.accessToken, 'gho_test_token')
  assert.equal(result.tokenType, 'bearer')
  assert.equal(result.scope, 'repo,read:org')
  assert.equal(result.refreshToken, null)
  assert.equal(result.expiresIn, null)
  assert.equal(result.refreshTokenExpiresIn, null)
})

test('exchangeCode keeps GitHub expiring-user-token fields when present', async () => {
  const result = await exchangeCode({
    fetchImpl: async () => new Response(JSON.stringify({
      access_token: 'ghu_access_1',
      token_type: 'bearer',
      scope: 'repo,read:org',
      refresh_token: 'ghr_refresh_1',
      expires_in: 28800,
      refresh_token_expires_in: 15897600,
    }), { status: 200, headers: { 'content-type': 'application/json' } }),
    clientId: 'id', clientSecret: 'secret', code: 'c', redirectUri: 'http://127.0.0.1:3334/oauth/callback',
  })
  assert.deepEqual(result, {
    accessToken: 'ghu_access_1',
    tokenType: 'bearer',
    scope: 'repo,read:org',
    refreshToken: 'ghr_refresh_1',
    expiresIn: 28800,
    refreshTokenExpiresIn: 15897600,
  })
})

test('refreshAccessToken sends the rotating refresh-token grant and returns the new token set', async () => {
  let captured
  const result = await refreshAccessToken({
    fetchImpl: async (url, init) => {
      captured = { url, init }
      return new Response(JSON.stringify({
        access_token: 'ghu_access_2',
        token_type: 'bearer',
        scope: 'repo,read:org',
        refresh_token: 'ghr_refresh_2',
        expires_in: 28800,
        refresh_token_expires_in: 15897600,
      }), { status: 200, headers: { 'content-type': 'application/json' } })
    },
    clientId: 'client-id', clientSecret: 'client-secret', refreshToken: 'ghr_refresh_1',
  })
  assert.equal(captured.url, 'https://github.com/login/oauth/access_token')
  assert.equal(captured.init.method, 'POST')
  assert.equal(captured.init.headers.Accept, 'application/json')
  assert.deepEqual(JSON.parse(captured.init.body), {
    client_id: 'client-id',
    client_secret: 'client-secret',
    grant_type: 'refresh_token',
    refresh_token: 'ghr_refresh_1',
  })
  assert.equal(result.accessToken, 'ghu_access_2')
  assert.equal(result.refreshToken, 'ghr_refresh_2')
  assert.equal(result.expiresIn, 28800)
  assert.equal(result.refreshTokenExpiresIn, 15897600)
})

test('refreshAccessToken surfaces rejected or malformed refresh responses without returning tokens', async () => {
  await assert.rejects(() => refreshAccessToken({
    fetchImpl: async () => new Response(JSON.stringify({ error: 'bad_refresh_token', error_description: 'The refresh token is invalid.' }), { status: 200 }),
    clientId: 'id', clientSecret: 'secret', refreshToken: 'ghr_bad',
  }), /GitHub rejected the token refresh: The refresh token is invalid\./)
  await assert.rejects(() => refreshAccessToken({
    fetchImpl: async () => new Response('{"refresh_token":"rotated-without-access"}', { status: 200 }),
    clientId: 'id', clientSecret: 'secret', refreshToken: 'ghr_old',
  }), /did not return an access token/)
  await assert.rejects(() => refreshAccessToken({
    fetchImpl: async () => new Response('<html>oops</html>', { status: 502 }),
    clientId: 'id', clientSecret: 'secret', refreshToken: 'ghr_old',
  }), /unexpected response \(HTTP 502\)/)
  await assert.rejects(() => refreshAccessToken({
    fetchImpl: async () => { throw new Error('socket closed') },
    clientId: 'id', clientSecret: 'secret', refreshToken: 'ghr_old',
  }), /Could not reach GitHub to refresh the access token.*socket closed/)
  await assert.rejects(() => refreshAccessToken({
    fetchImpl: async () => { throw new Error('must not be called') },
    clientId: 'id', clientSecret: 'secret', refreshToken: '',
  }), /refresh token is missing/)
})

test('exchangeCode surfaces GitHub OAuth errors without returning a token', async () => {
  const fakeFetch = async () => new Response(JSON.stringify({
    error: 'bad_verification_code',
    error_description: 'The code passed is incorrect or expired.',
  }), { status: 200, headers: { 'content-type': 'application/json' } })
  await assert.rejects(() => exchangeCode({
    fetchImpl: fakeFetch,
    clientId: 'client-id',
    clientSecret: 'client-secret',
    code: 'expired',
    redirectUri: 'http://127.0.0.1:3334/oauth/callback',
  }), /GitHub rejected the token exchange: The code passed is incorrect or expired\./)
})

test('exchangeCode rejects malformed and failed HTTP responses', async () => {
  await assert.rejects(() => exchangeCode({
    fetchImpl: async () => new Response('<html>oops</html>', { status: 502 }),
    clientId: 'id', clientSecret: 'secret', code: 'c', redirectUri: 'http://127.0.0.1:3334/oauth/callback',
  }), /unexpected response \(HTTP 502\)/)

  await assert.rejects(() => exchangeCode({
    fetchImpl: async () => { throw new Error('tcp reset') },
    clientId: 'id', clientSecret: 'secret', code: 'c', redirectUri: 'http://127.0.0.1:3334/oauth/callback',
  }), /Could not reach GitHub.*tcp reset/)
})

test('exchangeCode requires an access_token field', async () => {
  await assert.rejects(() => exchangeCode({
    fetchImpl: async () => new Response('{"token_type":"bearer"}', { status: 200 }),
    clientId: 'id', clientSecret: 'secret', code: 'c', redirectUri: 'http://127.0.0.1:3334/oauth/callback',
  }), /did not return an access token/)
})

test('revokeToken calls the GitHub application token endpoint with basic auth; failures are false', async () => {
  let captured
  const ok = await revokeToken({
    fetchImpl: async (url, init) => { captured = { url, init }; return new Response(null, { status: 204 }) },
    clientId: 'cid', clientSecret: 'csecret', accessToken: 'gho_token',
  })
  assert.equal(ok, true)
  assert.equal(captured.url, 'https://api.github.com/applications/cid/token')
  assert.equal(captured.init.method, 'DELETE')
  assert.equal(captured.init.headers.Authorization, `Basic ${Buffer.from('cid:csecret').toString('base64')}`)
  assert.deepEqual(JSON.parse(captured.init.body), { access_token: 'gho_token' })

  const failed = await revokeToken({
    fetchImpl: async () => new Response('{}', { status: 500 }),
    clientId: 'cid', clientSecret: 'csecret', accessToken: 'gho_token',
  })
  assert.equal(failed, false)

  const thrown = await revokeToken({
    fetchImpl: async () => { throw new Error('offline') },
    clientId: 'cid', clientSecret: 'csecret', accessToken: 'gho_token',
  })
  assert.equal(thrown, false)
})

test('callback pages escape untrusted text and never include scripts', () => {
  assert.equal(escapeHtml(`<script>alert("x")</script>&'`), '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;&amp;&#39;')
  const html = renderCallbackPage({ ok: false, title: 'Oops <x>', message: 'Bad & wrong', detail: '<img src=x onerror=alert(1)>' })
  assert.match(html, /Oops &lt;x&gt;/)
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/)
  assert.doesNotMatch(html, /<script/i)
  assert.doesNotMatch(html, /<img/i)
  assert.match(html, /Content-Security-Policy|style-src|doctype html/i)
})

test('constants point at the verified GitHub MCP and loopback callback', () => {
  assert.equal(MCP_URL, 'https://api.githubcopilot.com/mcp/')
  assert.equal(DEFAULT_PORT, 3334)
  assert.equal(CALLBACK_PATH, '/oauth/callback')
})
