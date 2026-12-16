# GitHub MCP Setup — UI notes

Design and implementation notes for the bundle-detail configuration panel (`plugins.bundle.config`, key `dsh-github-mcp-setup`). Files owned: `client.js`, `icon.svg`, this document.

## 1. What it is

A single calm, guided surface that takes a non-technical user from “no GitHub OAuth App” to “GitHub connected, N tools verified” without leaving the DSH plugin page:

1. **OAuth 应用** — create a GitHub OAuth App (one-time), copy the fixed callback URL, paste Client ID + Client secret.
2. **GitHub 授权** — one primary button opens GitHub in a new tab; the panel watches the local callback and reports each stage.
3. **连接完成** — a tasteful success state with tool count, up to six tool-name chips and the MCP endpoint, plus re-check and a confirm-then-disconnect action.

Everything is one React function component (`SetupPanel`) in a dependency-free `client.js` (plain browser script, `React.createElement` only, no build step). Registration follows the DSH template: `locale.register('githubMcpSetup', { zh, en })` and `slots.inject('plugins.bundle.config', …)` inside `ctx.effect(...)`, returned as `{ inject: ['slots', 'locale'], apply }`.

## 2. Visual system

**Mood:** macOS System Settings / iOS setup card. Large confident title, quiet secondary text, one primary action per state, soft rounded surfaces, hairline borders, restrained colour used only for meaning (blue = primary/progress, green = success, red = problem/destructive, amber = warning).

**Type & spacing**
- System stack only: `-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "PingFang SC", "Helvetica Neue", "Segoe UI", sans-serif`.
- Title `clamp(26px, 3.2vw, 32px)`, weight 700, tracking `-.035em`; card titles 20px/650; body 14px/1.5–1.65; secondary 12.5–13.5px; micro labels 11.5–12.5px, weight 600.
- Root max-width 980px (fills the ~700–950px slot), column gap 20px; cards padding 28px, radius 22px; inner tiles 44–48px radius 13–14px; buttons are pills (`999px`, min-height 40px, 46px for large CTAs), inputs 14px radius, chips/copy-fields 11–12px radius.
- Motion: 160–220ms on `cubic-bezier(.22,.8,.24,1)`; only transform/opacity/background transitions; a single soft rise entrance per section; pulsing dot for in-progress pill; spinner; indeterminate gold shimmer bar for the active verification rail; skeleton shimmer for the tool count while loading. `prefers-reduced-motion: reduce` collapses all animations/transitions to `0.001ms` (spinner keeps a slow rotation so “busy” stays legible; the indeterminate bar and dot pulse become static).

**Colour — theme tokens only.** There are zero literal hex/rgb/hsl values in `client.js`; every rule is scoped under `.ghms-root`, so the panel follows DSH light/dark and any future theme automatically.

| Local custom property | DSH token / derivation | Used for |
| --- | --- | --- |
| `--ghms-ink` | `--dsw-alias-label-primary` | body text, quiet button hover fill, shadows via `color-mix` |
| `--ghms-fg` | `--dsw-alias-label-on-color` | white glyph/check on colour fills, inset highlights |
| `--ghms-blue` | `--dsw-alias-state-business-primary` | primary CTA gradient, active step, links, focus ring, hero glow |
| `--ghms-link` / `--ghms-link-ink` | `--dsw-alias-link` / mixed 86% with ink | text links and ghost buttons |
| `--ghms-prop` | `--dsw-alias-state-success-primary` | success dots, check badge, saved icon tile; tints via `color-mix(… transparent / bg)` |
| `--ghms-ok-ink` | success 58% + ink | success text on tinted backgrounds (AA in both themes) |
| `--ghms-red` / `--ghms-red-ink` | `--dsw-alias-state-error-primary` / 84% with ink | error alert, inline confirm panel, destructive buttons |
| `--ghms-amber` / `--ghms-warn-ink` | `--dsw-alias-state-warn-primary` / 52% with ink | off-state icon tile, backend-unreachable banner |
| `--ghms-line` / `--ghms-line-soft` | `--dsw-alias-border-l2` / `border-l1` | card hairlines, dividers, inset rings |
| surfaces | `--dsw-alias-bg-base`, `bg-layer-2`, `bg-layer-3`, `card-fill`, `card-fill-hover`, `interactive-bg-hover`, `label-secondary/tertiary`, `border-l3` | cards, inputs, stepper capsule, chips, endpoint row, secondary hovers |

Primary buttons deliberately mix the semantic blue with `--ghms-ink` (darker in light theme, lighter in dark theme) and take their label from `--dsw-alias-label-primary-foreground`, which is white in light and near-black in dark — the same high-contrast inversion DSH's own primary button uses. Accent tints and shadows are all `color-mix(in srgb, var(--ghms-…) N%, transparent)`, never raw colour.

**Brand mark**
- Hero tile: original inline SVG mark (rounded key bow + shaft with a single tooth, tip becoming a four-point spark) drawn in `--ghms-fg` over a `color-mix` blue→teal tile, with a soft blue glow shadow. No Octocat or third-party logo.
- `icon.svg`: transparent 36×36 canvas, same key-with-spark silhouette without a tile; indigo/blue/teal gradient strokes (`ghmsIconStroke`, `ghmsIconSpark` gradient ids), ~24-unit optical footprint centred in the canvas, 2.8-unit strokes so it still reads at 18px. No scripts/styles/text/images; well-formed XML.
- All other iconography (shield, key, copy, check, eye/eye-off, spinner, chevrons, external link, branch, power, refresh, pencil, alert, clock) is original 24-unit inline SVG using `currentColor`.

## 3. Layout & state matrix

```
.ghms-root
├─ hero            tile · eyebrow (“DeepSeek Harness 插件”) · title “连接 GitHub” · subtitle … · status pill (right; wraps below tile when narrow)
├─ [backend banner] amber inline banner when the last /status refresh failed (keeps existing data; 重试)
├─ [toast]         floating pill for 已保存 / 已断开连接 / 复制失败
├─ stepper         <ol> ① OAuth 应用 ② GitHub 授权 ③ 连接完成 — done / current / upcoming
└─ sections… (order adapts to state)
   ├─ credentials card   saved summary (green check tile, masked Client ID ••••, 已保存 tag, 修改) or edit form; hidden once the flow reaches exchanging/connecting/probing
   ├─ setup guide card   shown while oauth not configured: 3 numbered steps, GitHub “New OAuth App” link, Homepage example, callback URL copy field, Client ID + secret form
   ├─ authorize card     configured, not connected: 3 reassurance rows + primary “使用 GitHub 授权”
   ├─ progress card      waiting / exchanging / connecting / probing: spinner tile, state title, 4-segment phase rail, cancel, reopen link when authorizeUrl is known
   ├─ problem card       flow error or connection failed: red alert(s) with verbatim host message, 重试授权 / 重新授权 / 重新检测 / 断开连接
   ├─ off card           installed but disabled: amber info tile + “启用并重新授权”
   ├─ success card       installed & connected: green badge, “GitHub 已连接”, metrics (tool count | server identity), ≤6 tool chips + “+N 更多”, endpoint row, 重新检测, red text 断开连接 with inline confirm
   ├─ tools card         tools available alongside non-connected states (loading shimmer / ready count / error message)
   ├─ progress extras    connecting or off/unknown verification panels with cancel/重试
   ├─ setup-complete     quiet “已完成设置” card with edit credentials entry
   └─ footer             shield icon + local-credential privacy line · version + endpoint right-aligned (wraps on narrow)
```

Stepper rules: step 1 is complete once credentials are configured; step 2 is current while idle / waiting / cancelled / error-without-connection and becomes complete when token exchange starts; step 3 is current for exchanging → probing → connected (and for failed / off / connecting), with steps 1–2 checked. Each step carries an `aria-current="step"` and visually-hidden state text.

Status pill: neutral “未连接” / “已停用”, green “已连接” (pulse ring, static under reduced motion), blue “连接中…” / “进行中” with a breathing dot, amber “正在验证…”, red “需要处理”. UI chrome stays Simplified Chinese for the default `zh` dictionary; every visible string — including aria-labels, placeholders and screen-reader state text — goes through `t()`; zh and en dictionaries are key-for-key identical (140 keys each).

## 4. Interactions

- **Status loading/polling.** `GET /status` on mount. A recursive `setTimeout` polls every 1500ms while `flow.state` ∈ waiting/exchanging/connecting/probing, or `connection.state === 'connecting'`, or `tools.state === 'loading'`; otherwise every 5000ms. `visibilitychange` → visible triggers an immediate refresh. All requests run through `requestJson`, which rejects non-2xx or `{ok:false}` responses with the host's `error` (or falls back to the HTTP status text), and a monotonic request-id ref drops stale responses; `mountedRef` guards every post-unmount `setState`. A failed poll sets a non-blocking banner instead of clearing the last good status; the next successful poll clears it.
- **Credential save/edit.** Unconfigured: primary “保存并继续” is disabled until Client ID and secret are non-empty (whitespace-only is rejected on submit with inline validation). Configured: a compact saved card shows a masked Client ID (first 4 / last 4 when long; short IDs become `••••••`) and never renders the secret; “修改” swaps in the form prefilled with the Client ID and an empty secret whose placeholder reads “已安全保存，留空表示不更改”; “取消” restores the saved card; whitespace-only secret is sent as empty, preserving the stored one. Inputs are `autocomplete="off"` + `spellCheck={false}` + `autoCapitalize="none"`; the secret is `type="password"` with an eye / eye-off toggle (`aria-pressed`, localized `aria-label`), and is cleared from state as soon as the save succeeds. Enter submits the form. While saving the button shows a spinner and `aria-busy="true"`; errors render inline in a red alert; success shows a green “已保存” alert plus a transient toast.
- **Copy.** Copy buttons use `navigator.clipboard.writeText` when available (handling the rejected promise) and fall back to a hidden textarea + `select()` / `execCommand('copy')`; the button swaps to a check icon + “已复制” for ~1.8s, or “复制失败” with a red toast. Callback URL is a read-only code pill; the endpoint row has its own copy button.
- **Authorize (popup-safe).** Clicking “使用 GitHub 授权” synchronously calls `window.open('', '_blank')` inside the click handler, sets `win.opener = null` best-effort, sets the pending UI state, then awaits `POST /authorize {}`. On success it navigates the pre-opened window to `authorizeUrl`; on failure it closes that window and shows the error. If the window was blocked or navigation throws, the returned URL is kept in component state and a prominent fallback panel appears with an `<a target="_blank" rel="noopener noreferrer">` “打开 GitHub 授权页”, “复制链接”, and later “重新打开授权页” while waiting. The button shows a spinner + “正在打开 GitHub…” and is disabled while pending.
- **Waiting / progress.** Waiting shows a calm pulsing spinner tile, the 4-phase rail (在 GitHub 批准 → 交换令牌 → 保存连接 → 验证工具), “已在新标签页打开 GitHub，请在浏览器中完成授权后回到这里。”, optional reopen/copy fallbacks and a ghost “取消” button (`POST /cancel`). Exchanging / connecting / probing reuse the same card with distinct titles (“正在交换访问令牌…”, “正在保存连接…”, “正在验证可用工具…”) and rail phases. The page updates itself by polling; no manual refresh needed.
- **Errors.** Flow error (no installed connection): red alert with verbatim, wrap-anywhere host text + “重试授权” + “重新检测”. `connection.state === 'failed'`: “连接未能建立” with the connection error and “重新授权” / “重新检测” / “断开连接”. `tools.state === 'error'`: the success card stays, tool metric shows “—” and an inline red “无法验证工具” alert with the host message; “重新检测” re-runs `POST /probe`.
- **Off / connecting / unknown.** `installed && state === 'off'`: amber info card “GitHub 连接已停用” with primary “启用并重新授权” (calls `/authorize`). `connecting`: verifying panel + tools row, with cancel/re-check actions when not part of an active flow. Tools still render when `tools.ready`.
- **Disconnect.** First click on the quiet red “断开连接” replaces the action row with an inline, red-tinted confirmation panel (“确定断开连接吗？” + consequence copy + 取消 + solid red 断开连接) — no `window.confirm`, no modal. Confirm calls `POST /disconnect`, refreshes status immediately, shows a “已断开连接” toast; failures surface inline and leave the confirm panel open for retry. Busy state disables both actions and shows a spinner.
- **Re-check.** “重新检测” calls `POST /probe`, then refreshes; spinner while pending; failures show inline.

## 5. Accessibility

- Semantic structure: the root is a labelled `<section aria-labelledby="ghms-hero-title">` (implicit region); the stepper is an `<ol aria-label="连接步骤">`; each card is a `<section aria-labelledby>` (or `aria-label`); the footer is a small group at the end. Because the panel is embedded in a host page that already owns the `<h1>`, headings start at `<h2>` for the hero title, `<h3>` for card titles and `<h4>` for the numbered guide sub-steps — a clean, non-skipping outline beneath the bundle detail page. Decorative SVGs carry `aria-hidden="true"` and `focusable="false"`; `AppMark` sits in an `aria-hidden` tile.
- All controls are real `<button type="button">` (or `<a>`/`<input>`), in DOM order, with visible `:focus-visible` outlines (2px `--ghms-blue` ring with offset) and never removed. Links opening GitHub use `target="_blank"` + `rel="noopener noreferrer"` and an external-link glyph.
- Inputs have explicit `<label for>`, `id`, and `aria-describedby` hints where present. Icon-only buttons (copy, show/hide secret) have localized `aria-label`s; the secret toggle also exposes `aria-pressed`.
- Async feedback: banners, toasts and info alerts use `role="status"`; error alerts use `role="alert"`; in addition a single visually-hidden `role="status" aria-live="polite" aria-atomic="true"` region announces a concise sentence whenever the high-level state changes (need setup → ready to authorize → waiting → exchanging → connecting → probing → connected with tool count, or error/off/backend unreachable). Buttons set `aria-busy="true"` while pending and are truly `disabled`; the credential form disables its submit when invalid; the progress card is `aria-busy="true"`. Status is never conveyed by colour alone — pills and steps include text and icons; step state is spoken via visually-hidden text.
- Copy feedback is both visual (icon + label swap) and toast (`role="status"`), with “复制失败” surfaced in an alert-style toast on failure.
- Touch targets: buttons ≥ 40px tall (32px for small inline copy buttons, which are padded and separated); text contrast relies on DSH's semantic tokens plus `color-mix` toward ink for coloured text so success/error/warn labels remain legible on light and dark surfaces.
- `prefers-reduced-motion` is honoured as described in §2.

## 6. Responsive behaviour

- ≥ 641px: hero in one row (tile + text + pill), three step segments with pill highlight, two-column metrics grid, action rows wrap naturally.
- ≤ 640px: status pill moves under the tile-aligned text block, stepper segments centre with labels allowed to wrap instead of truncating, metrics collapse to one column, all action buttons become full-width with centred icon + label (confirmation buttons share the row 50/50), chips shrink to 150px max, and the footer wraps onto two rows (privacy line, then version + endpoint meta).
- Nothing overflows horizontally: the hero glow stays inside the root bounds, the endpoint URL wraps with `overflow-wrap: anywhere` (ident and URL may share a row or stack), long host error strings wrap anywhere, and flex children carry `min-width: 0`.

## 7. Verification performed

- `node --check client.js` passes; the module was evaluated in Node with a minimal loader/ctx shim: id, `{inject, apply}`, 140/140 zh/en key parity, every literal `t('…')` key exists, and a scan for hex/rgb/hsl literals in `client.js` returns zero matches.
- `icon.svg` parsed with `lxml.etree` (root `svg`, 36×36, viewBox `0 0 36 36`, 15 elements) — no scripts/styles/text/images.
- Real-browser (Chrome, desktop) QA against a temporary mock-status harness using the verified DSH light and dark alias values and a React 18 UMD build: screenshots reviewed for unconfigured (top/bottom), typed form with revealed secret, saved card, edit form, waiting, probing, connected (12 tools), 41-tool “+N 更多”, tools loading, tools error, flow error, connection failed, off, inline confirm (light + dark), backend-unreachable banner, English locale, and narrow widths (~740px single column and ~500–590 CSS px zoomed-emulated phone width). Three issues found this way were fixed: a horizontal overflow from the hero glow pseudo-element, a `.ghms-root button` reset outranking button-variant colours/fonts (primary label rendered dark, destructive action rendered neutral), and the stepper advancing to step 3 during `waiting`; a fourth narrow-screen fix made full-width buttons keep icon + label on one line and stopped step labels from ellipsizing. QA harness and screenshots were temporary and are not part of the plugin.

## 8. API assumptions & risks

- All calls are same-origin JSON under `/dsh-github-mcp-setup/api`: `GET /status`, `POST /credentials {clientId, clientSecret}`, `POST /authorize {}` → `{ok, authorizeUrl}`, `POST /cancel {}`, `POST /probe {}`, `POST /disconnect {}`. `POST /reset` is intentionally never called.
- `POST` responses are only required to return `{ok:true}`; the panel always refreshes via `GET /status` afterwards. If `/credentials` returns `{ok:true, status}` the extra status is ignored in favour of the fresh GET (one extra request, no stale merge).
- Errors are read from `data.error` for any non-2xx or `{ok:false}` JSON; non-JSON/network failures fall back to localized generic copy. Host `flow.error`, `connection.error`, `tools.message` are displayed verbatim as plain text (never HTML-injected) in error/info areas only; `flow.message` is not shown as a heading to avoid mixing languages in the primary hierarchy.
- Optimistic/fallback states: while the very first `GET /status` is pending (or failed with no data), a calm loading skeleton/“无法连接” state is shown. `configured` also accepts `flow.state === 'connected'` in case the backend reports a completed flow before `oauth.configured` flips. `connected` requires `connection.installed === true && connection.state === 'connected'`; `installing`/`connecting` without an active flow still renders the verifying panel and auto-polls.
- If a user blocks popups, the pre-opened window is `null` and the component falls back to the inline authorize link/copy panel — authorization is never a dead end. `noopener` is applied by nulling `win.opener` before navigation because Chrome returns `null` from `window.open` when the `noopener` feature is requested.
- Status fields are treated defensively (missing `oauth`/`flow`/`connection`/`tools`, empty `names`, absent `version`/`mcpUrl`), since a half-initialised backend must not crash the slot.
- The component keeps its own state independent of host re-renders; effects depend on stable callbacks only (`loadStatus`, `fastPolling`, `pollTick`), so frequent slot re-renders do not restart polling or reset the form. If the host ever remounts the slot, unsaved form input is lost by design.
- Clipboard writes require a secure context or user gesture; the textarea fallback covers plain-HTTP/file-style hosts, and failure is reported via toast rather than silently ignored.
