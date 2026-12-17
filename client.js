window.__ModuleLoader__.load({
  id: 'dsh-github-mcp-setup',
  factory(require) {
    const React = require('react');
    const { useState, useEffect, useRef, useCallback, useMemo } = React;
    const h = React.createElement;

    const API_BASE = '/dsh-github-mcp-setup/api';
    const OAUTH_NEW_URL = 'https://github.com/settings/applications/new';
    const HOMEPAGE_EXAMPLE = 'https://github.com/github/github-mcp-server';

    /* ------------------------------------------------------------------ */
    /* Styles: every rule is scoped under .ghms-root; every colour comes   */
    /* from DSH alias tokens (or color-mix of them).                       */
    /* ------------------------------------------------------------------ */
    const CSS = `
.ghms-root, .ghms-root * { box-sizing: border-box; }
.ghms-root {
  --ghms-ink: var(--dsw-alias-label-primary);
  --ghms-fg: var(--dsw-alias-label-on-color);
  --ghms-prop: var(--dsw-alias-state-success-primary);
  --ghms-amber: var(--dsw-alias-state-warn-primary);
  --ghms-red: var(--dsw-alias-state-error-primary);
  --ghms-blue: var(--dsw-alias-state-business-primary);
  --ghms-link: var(--dsw-alias-link);
  --ghms-ok-ink: color-mix(in srgb, var(--ghms-prop) 58%, var(--ghms-ink));
  --ghms-red-ink: color-mix(in srgb, var(--ghms-red) 84%, var(--ghms-ink));
  --ghms-warn-ink: color-mix(in srgb, var(--ghms-amber) 52%, var(--ghms-ink));
  --ghms-link-ink: color-mix(in srgb, var(--ghms-link) 86%, var(--ghms-ink));
  --ghms-line: var(--dsw-alias-border-l2);
  --ghms-line-soft: var(--dsw-alias-border-l1);
  --ghms-ease: cubic-bezier(.22,.8,.24,1);
  position: relative;
  width: 100%;
  max-width: 980px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 20px;
  color: var(--ghms-ink);
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "PingFang SC", "Helvetica Neue", "Segoe UI", sans-serif;
  font-size: 14px;
  line-height: 1.5;
  letter-spacing: -0.006em;
  text-align: left;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  isolation: isolate;
}
.ghms-root::before {
  content: "";
  position: absolute;
  z-index: -1;
  left: 0;
  right: 0;
  top: -64px;
  height: 240px;
  pointer-events: none;
  background: radial-gradient(56% 62% at 50% 0%, color-mix(in srgb, var(--ghms-blue) 11%, transparent) 0%, transparent 72%);
}
.ghms-root :focus { outline: none; }
.ghms-root :focus-visible { outline: 2px solid var(--ghms-blue); outline-offset: 2px; }
.ghms-root :where(button) { font: inherit; color: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
.ghms-root a { -webkit-tap-highlight-color: transparent; }
.ghms-sr {
  position: absolute !important;
  width: 1px; height: 1px;
  margin: -1px; padding: 0; border: 0;
  overflow: hidden;
  clip: rect(0 0 0 0);
  clip-path: inset(50%);
  white-space: nowrap;
  word-break: normal;
}
.ghms-icon { flex: none; display: inline-block; vertical-align: middle; }

/* ---------- hero ---------- */
.ghms-hero { display: flex; align-items: center; flex-wrap: wrap; gap: 14px 18px; padding: 6px 4px 0; }
.ghms-hero__main { display: flex; align-items: center; gap: 18px; flex: 1 1 380px; min-width: 0; }
.ghms-tile {
  flex: none; width: 64px; height: 64px; border-radius: 18px;
  display: grid; place-items: center;
  color: var(--ghms-fg);
  background: linear-gradient(150deg, color-mix(in srgb, var(--ghms-blue) 86%, var(--ghms-ink)) 0%, color-mix(in srgb, var(--ghms-blue) 58%, var(--ghms-prop)) 100%);
  box-shadow: 0 12px 26px -12px color-mix(in srgb, var(--ghms-blue) 70%, transparent), inset 0 1px 0 color-mix(in srgb, var(--ghms-fg) 34%, transparent), inset 0 -1px 0 color-mix(in srgb, var(--ghms-ink) 12%, transparent);
}
.ghms-mark { display: block; }
.ghms-hero__text { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.ghms-eyebrow { font-size: 12px; font-weight: 600; letter-spacing: .02em; color: var(--dsw-alias-label-tertiary); }
.ghms-title { margin: 0; font-size: clamp(24px, 3.2vw, 30px); line-height: 1.16; font-weight: 700; letter-spacing: -.028em; color: var(--ghms-ink); }
.ghms-subtitle { margin: 2px 0 0; font-size: 14px; line-height: 1.55; color: var(--dsw-alias-label-secondary); max-width: 58ch; }
.ghms-hero__pill { flex: none; margin-left: auto; }

/* ---------- status pill ---------- */
.ghms-pill {
  display: inline-flex; align-items: center; gap: 7px;
  min-height: 30px; padding: 0 13px 0 11px;
  border-radius: 999px; border: 1px solid transparent;
  font-size: 12.5px; font-weight: 600; letter-spacing: 0; white-space: nowrap;
  transition: background-color .2s var(--ghms-ease), color .2s var(--ghms-ease);
}
.ghms-pill__dot { flex: none; width: 7px; height: 7px; border-radius: 50%; background: currentColor; box-shadow: 0 0 0 3px color-mix(in srgb, currentColor 16%, transparent); }
.ghms-pill--neutral { color: var(--dsw-alias-label-secondary); background: color-mix(in srgb, var(--ghms-ink) 5%, transparent); border-color: var(--ghms-line-soft); }
.ghms-pill--progress { color: var(--ghms-link-ink); background: color-mix(in srgb, var(--ghms-blue) 12%, transparent); border-color: color-mix(in srgb, var(--ghms-blue) 22%, transparent); }
.ghms-pill--progress .ghms-pill__dot { animation: ghms-breathe 1.3s ease-in-out infinite; }
.ghms-pill--success { color: var(--ghms-ok-ink); background: color-mix(in srgb, var(--ghms-prop) 15%, transparent); border-color: color-mix(in srgb, var(--ghms-prop) 24%, transparent); }
.ghms-pill--danger { color: var(--ghms-red-ink); background: color-mix(in srgb, var(--ghms-red) 11%, transparent); border-color: color-mix(in srgb, var(--ghms-red) 22%, transparent); }

/* ---------- stepper ---------- */
.ghms-steps {
  list-style: none; margin: 0; padding: 5px;
  display: flex; gap: 4px;
  border-radius: 18px;
  background: var(--dsw-alias-card-fill);
  border: 1px solid var(--ghms-line-soft);
  box-shadow: inset 0 1px 0 color-mix(in srgb, var(--ghms-fg) 14%, transparent), 0 1px 2px color-mix(in srgb, var(--ghms-ink) 4%, transparent);
}
.ghms-step {
  flex: 1 1 0; min-width: 0;
  display: flex; align-items: center; gap: 9px;
  padding: 8px 12px; border-radius: 13px;
  color: var(--dsw-alias-label-tertiary);
  font-size: 13px; font-weight: 600; letter-spacing: -.006em;
  transition: background-color .22s var(--ghms-ease), color .22s var(--ghms-ease), box-shadow .22s var(--ghms-ease);
}
.ghms-step__dot {
  flex: none; width: 24px; height: 24px; border-radius: 50%;
  display: grid; place-items: center;
  font-size: 12px; font-weight: 700; font-variant-numeric: tabular-nums;
  color: var(--dsw-alias-label-secondary);
  background: color-mix(in srgb, var(--ghms-ink) 7%, transparent);
  transition: background-color .22s var(--ghms-ease), color .22s var(--ghms-ease), box-shadow .22s var(--ghms-ease);
}
.ghms-step__label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ghms-step--done { color: var(--dsw-alias-label-secondary); }
.ghms-step--done .ghms-step__dot { color: var(--ghms-ok-ink); background: color-mix(in srgb, var(--ghms-prop) 18%, transparent); }
.ghms-step--current { color: var(--ghms-ink); background: var(--dsw-alias-bg-layer-2); box-shadow: 0 1px 2px color-mix(in srgb, var(--ghms-ink) 8%, transparent), inset 0 0 0 1px var(--ghms-line-soft); }
.ghms-step--current .ghms-step__dot {
  color: var(--dsw-alias-label-primary-foreground);
  background: linear-gradient(180deg, color-mix(in srgb, var(--ghms-blue) 82%, var(--ghms-ink)) 0%, color-mix(in srgb, var(--ghms-blue) 92%, var(--ghms-ink)) 100%);
  box-shadow: 0 1px 3px color-mix(in srgb, var(--ghms-blue) 40%, transparent);
}

/* ---------- toast / banner ---------- */
.ghms-toastrow { display: flex; justify-content: center; margin: -4px 0; }
.ghms-toast {
  display: inline-flex; align-items: center; gap: 8px;
  padding: 7px 14px 7px 11px; border-radius: 999px;
  font-size: 13px; font-weight: 600;
  color: var(--ghms-ok-ink);
  background: color-mix(in srgb, var(--ghms-prop) 13%, var(--dsw-alias-bg-base));
  border: 1px solid color-mix(in srgb, var(--ghms-prop) 26%, transparent);
  animation: ghms-rise .28s var(--ghms-ease) both;
}
.ghms-toast--danger { color: var(--ghms-red-ink); background: color-mix(in srgb, var(--ghms-red) 10%, var(--dsw-alias-bg-base)); border-color: color-mix(in srgb, var(--ghms-red) 24%, transparent); }
.ghms-banner {
  display: flex; align-items: center; flex-wrap: wrap; gap: 8px 12px;
  padding: 10px 10px 10px 14px; border-radius: 14px;
  background: color-mix(in srgb, var(--ghms-amber) 11%, transparent);
  border: 1px solid color-mix(in srgb, var(--ghms-amber) 28%, transparent);
  color: var(--ghms-ink); font-size: 13px; line-height: 1.5;
  animation: ghms-rise .28s var(--ghms-ease) both;
}
.ghms-banner__icon { flex: none; display: grid; place-items: center; color: var(--ghms-warn-ink); }
.ghms-banner__text { flex: 1 1 260px; min-width: 0; display: flex; flex-wrap: wrap; column-gap: 6px; }
.ghms-banner__title { font-weight: 600; color: var(--ghms-warn-ink); }
.ghms-banner__hint { color: var(--dsw-alias-label-secondary); }

/* ---------- buttons ---------- */
.ghms-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  min-height: 40px; padding: 0 18px;
  border-radius: 999px; border: 1px solid transparent;
  font-size: 14px; font-weight: 600; letter-spacing: -.01em; line-height: 1.2;
  white-space: nowrap; text-decoration: none; user-select: none;
  transition: background-color .18s var(--ghms-ease), border-color .18s var(--ghms-ease), color .18s var(--ghms-ease), box-shadow .18s var(--ghms-ease), transform .16s var(--ghms-ease), opacity .18s var(--ghms-ease);
}
.ghms-btn:active:not(:disabled) { transform: scale(.972); }
.ghms-btn:disabled { opacity: .5; cursor: default; }
.ghms-btn--lg { min-height: 46px; padding: 0 24px; font-size: 15px; }
.ghms-btn--sm { min-height: 32px; padding: 0 13px; font-size: 13px; gap: 6px; }
.ghms-btn--primary {
  color: var(--dsw-alias-label-primary-foreground);
  background: linear-gradient(180deg, color-mix(in srgb, var(--ghms-blue) 82%, var(--ghms-ink)) 0%, color-mix(in srgb, var(--ghms-blue) 92%, var(--ghms-ink)) 100%);
  box-shadow: 0 1px 2px color-mix(in srgb, var(--ghms-ink) 20%, transparent), 0 6px 14px -8px color-mix(in srgb, var(--ghms-blue) 65%, transparent), inset 0 1px 0 color-mix(in srgb, var(--ghms-fg) 24%, transparent);
}
.ghms-btn--primary:hover:not(:disabled) {
  background: linear-gradient(180deg, color-mix(in srgb, var(--ghms-blue) 72%, var(--ghms-ink)) 0%, color-mix(in srgb, var(--ghms-blue) 86%, var(--ghms-ink)) 100%);
}
.ghms-btn--danger {
  color: var(--dsw-alias-label-primary-foreground);
  background: linear-gradient(180deg, color-mix(in srgb, var(--ghms-red) 86%, var(--ghms-ink)) 0%, color-mix(in srgb, var(--ghms-red) 94%, var(--ghms-ink)) 100%);
  box-shadow: 0 1px 2px color-mix(in srgb, var(--ghms-red) 28%, transparent), inset 0 1px 0 color-mix(in srgb, var(--ghms-fg) 22%, transparent);
}
.ghms-btn--danger:hover:not(:disabled) {
  background: linear-gradient(180deg, color-mix(in srgb, var(--ghms-red) 76%, var(--ghms-ink)) 0%, color-mix(in srgb, var(--ghms-red) 88%, var(--ghms-ink)) 100%);
}
.ghms-btn--secondary {
  color: var(--ghms-ink);
  background: color-mix(in srgb, var(--ghms-ink) 6%, transparent);
  box-shadow: inset 0 0 0 1px var(--ghms-line-soft);
}
.ghms-btn--secondary:hover:not(:disabled) { background: color-mix(in srgb, var(--ghms-ink) 10%, transparent); }
.ghms-btn--quiet { color: var(--dsw-alias-label-secondary); background: transparent; }
.ghms-btn--quiet:hover:not(:disabled) { color: var(--ghms-ink); background: color-mix(in srgb, var(--ghms-ink) 6%, transparent); }
.ghms-btn--ghost { color: var(--ghms-link-ink); background: transparent; }
.ghms-btn--ghost:hover:not(:disabled) { background: color-mix(in srgb, var(--ghms-link) 10%, transparent); }
.ghms-btn--destructive { color: var(--ghms-red-ink); background: transparent; }
.ghms-btn--destructive:hover:not(:disabled) { background: color-mix(in srgb, var(--ghms-red) 10%, transparent); }

/* ---------- cards ---------- */
.ghms-card {
  position: relative;
  padding: 28px;
  border-radius: 22px;
  background: var(--dsw-alias-card-fill);
  border: 1px solid var(--ghms-line-soft);
  box-shadow: 0 1px 2px color-mix(in srgb, var(--ghms-ink) 4%, transparent), 0 18px 40px -28px color-mix(in srgb, var(--ghms-ink) 30%, transparent), inset 0 1px 0 color-mix(in srgb, var(--ghms-fg) 14%, transparent);
  animation: ghms-rise .34s var(--ghms-ease) both;
  scroll-margin-top: 16px;
  min-width: 0;
}
.ghms-card__head { display: flex; align-items: flex-start; gap: 14px; margin-bottom: 20px; }
.ghms-card__glyph {
  flex: none; width: 44px; height: 44px; border-radius: 13px;
  display: grid; place-items: center;
  color: var(--ghms-link-ink);
  background: color-mix(in srgb, var(--ghms-blue) 11%, transparent);
}
.ghms-card__glyph--success { color: var(--ghms-ok-ink); background: color-mix(in srgb, var(--ghms-prop) 16%, transparent); }
.ghms-card__glyph--danger { color: var(--ghms-red-ink); background: color-mix(in srgb, var(--ghms-red) 12%, transparent); }
.ghms-card__glyph--warn { color: var(--ghms-warn-ink); background: color-mix(in srgb, var(--ghms-amber) 15%, transparent); }
.ghms-card__headtext { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 3px; }
.ghms-card__title { margin: 0; font-size: 19px; line-height: 1.3; font-weight: 700; letter-spacing: -.018em; color: var(--ghms-ink); }
.ghms-card__desc { margin: 0; font-size: 13.5px; line-height: 1.62; color: var(--dsw-alias-label-secondary); }
.ghms-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-top: 22px; }
.ghms-actions--split { justify-content: space-between; }
.ghms-actions__group { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.ghms-foothint { display: flex; align-items: flex-start; gap: 7px; margin: 12px 2px 0; font-size: 12.5px; line-height: 1.55; color: var(--dsw-alias-label-tertiary); }
.ghms-foothint .ghms-icon { margin-top: 2px; }
.ghms-foothint + .ghms-foothint { margin-top: 6px; }

/* ---------- setup guide ---------- */
.ghms-guide { list-style: none; margin: 0 0 4px; padding: 0; display: flex; flex-direction: column; }
.ghms-guide__item { position: relative; padding: 0 0 22px 46px; }
.ghms-guide__item:last-child { padding-bottom: 0; }
.ghms-guide__item:not(:last-child)::after {
  content: ""; position: absolute; left: 15.5px; top: 36px; bottom: 8px; width: 1px;
  background: linear-gradient(180deg, var(--ghms-line), color-mix(in srgb, var(--ghms-line) 30%, transparent));
}
.ghms-guide__num {
  position: absolute; left: 0; top: 0; width: 32px; height: 32px; border-radius: 50%;
  display: grid; place-items: center;
  font-size: 13px; font-weight: 700; font-variant-numeric: tabular-nums;
  color: var(--ghms-ink);
  background: var(--dsw-alias-bg-layer-2);
  box-shadow: inset 0 0 0 1px var(--ghms-line), 0 1px 2px color-mix(in srgb, var(--ghms-ink) 6%, transparent);
}
.ghms-guide__title { margin: 5px 0 0; font-size: 15px; line-height: 1.4; font-weight: 600; letter-spacing: -.012em; color: var(--ghms-ink); }
.ghms-guide__body { margin: 4px 0 0; font-size: 13.5px; line-height: 1.62; color: var(--dsw-alias-label-secondary); }
.ghms-inline-action { margin-top: 9px; }
.ghms-link {
  display: inline-flex; align-items: center; gap: 5px;
  padding: 3px 9px 3px 10px; margin-left: -10px; border-radius: 999px;
  color: var(--ghms-link-ink); font-size: 13.5px; font-weight: 600; text-decoration: none;
  transition: background-color .16s var(--ghms-ease), color .16s var(--ghms-ease);
}
.ghms-link:hover { background: color-mix(in srgb, var(--ghms-link) 10%, transparent); }
.ghms-link__icon { margin-top: 1px; }
.ghms-fieldblock { margin-top: 10px; display: flex; flex-direction: column; gap: 5px; }
.ghms-fieldlabel { font-size: 12.5px; font-weight: 600; color: var(--ghms-ink); letter-spacing: 0; }
.ghms-example { font-size: 13px; line-height: 1.7; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.ghms-inlinecode {
  display: inline-block; padding: 1px 7px; margin: 0 2px; border-radius: 6px;
  font-family: ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace; font-size: 12.5px;
  color: var(--ghms-ink);
  background: color-mix(in srgb, var(--ghms-ink) 6%, transparent);
  border: 1px solid var(--ghms-line-soft);
  overflow-wrap: anywhere;
}
.ghms-copyfield { margin-top: 12px; display: flex; flex-direction: column; gap: 6px; align-items: flex-start; }
.ghms-code {
  display: inline-flex; align-items: center; gap: 6px;
  max-width: 100%; min-height: 36px; padding: 2px 5px 2px 12px;
  border-radius: 11px;
  background: color-mix(in srgb, var(--ghms-ink) 5%, transparent);
  border: 1px solid var(--ghms-line-soft);
  color: var(--ghms-ink);
}
.ghms-code--block { display: flex; width: 100%; align-items: flex-start; }
.ghms-code__text {
  min-width: 0; flex: 1 1 auto;
  padding: 7px 0;
  font-family: ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12.5px; line-height: 1.45; color: var(--ghms-ink);
  overflow-wrap: anywhere; word-break: break-word;
  user-select: all;
}
.ghms-copybtn {
  flex: none; display: inline-flex; align-items: center; justify-content: center; gap: 5px;
  height: 28px; min-width: 28px; padding: 0 6px;
  border: 0; border-radius: 8px; background: transparent;
  color: var(--dsw-alias-label-secondary);
  transition: background-color .16s var(--ghms-ease), color .16s var(--ghms-ease), transform .12s var(--ghms-ease), padding .16s var(--ghms-ease);
}
.ghms-copybtn:hover { color: var(--ghms-ink); background: color-mix(in srgb, var(--ghms-ink) 8%, transparent); }
.ghms-copybtn:active { transform: scale(.93); }
.ghms-copybtn--ok { color: var(--ghms-ok-ink); padding: 0 9px 0 6px; }
.ghms-copybtn__text { font-size: 12px; font-weight: 600; white-space: nowrap; }

/* ---------- form ---------- */
.ghms-form { display: flex; flex-direction: column; gap: 16px; margin-top: 4px; }
.ghms-field { display: flex; flex-direction: column; gap: 7px; min-width: 0; }
.ghms-labelrow { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; }
.ghms-label { font-size: 13px; font-weight: 600; color: var(--ghms-ink); letter-spacing: 0; }
.ghms-fieldhint { margin: 0; font-size: 12.5px; line-height: 1.55; color: var(--dsw-alias-label-secondary); }
.ghms-inputwrap { position: relative; display: flex; align-items: center; }
.ghms-input {
  width: 100%; height: 44px; padding: 0 14px;
  border-radius: 12px; border: 1px solid var(--ghms-line);
  background: var(--dsw-alias-bg-base);
  color: var(--ghms-ink);
  font: inherit; font-size: 14px; letter-spacing: 0;
  box-shadow: inset 0 1px 1px color-mix(in srgb, var(--ghms-ink) 4%, transparent);
  transition: border-color .16s var(--ghms-ease), box-shadow .16s var(--ghms-ease), background-color .16s var(--ghms-ease);
  -webkit-appearance: none; appearance: none;
}
.ghms-input--secret { padding-right: 50px; }
.ghms-input--mono { font-family: ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace; font-size: 13px; letter-spacing: .02em; }
.ghms-input::placeholder { color: var(--dsw-alias-label-tertiary); opacity: 1; letter-spacing: 0; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Helvetica Neue", "Segoe UI", sans-serif; font-size: 13.5px; }
.ghms-input:hover:not(:disabled) { border-color: var(--dsw-alias-border-l3); }
.ghms-root .ghms-input:focus-visible {
  outline: none;
  border-color: var(--ghms-blue);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--ghms-blue) 24%, transparent);
}
.ghms-input:disabled { opacity: .62; cursor: default; }
.ghms-iconbtn { flex: none; display: inline-grid; place-items: center; width: 30px; height: 30px; padding: 0; border: 0; border-radius: 9px; background: transparent; color: var(--dsw-alias-label-secondary); transition: background-color .16s var(--ghms-ease), color .16s var(--ghms-ease), transform .12s var(--ghms-ease); }
.ghms-iconbtn:hover:not(:disabled) { color: var(--ghms-ink); background: color-mix(in srgb, var(--ghms-ink) 8%, transparent); }
.ghms-input__toggle { position: absolute; right: 7px; top: 50%; transform: translateY(-50%); width: 30px; height: 30px; border-radius: 9px; }
.ghms-input__toggle:active:not(:disabled) { transform: translateY(-50%) scale(.92); }
.ghms-input__toggle:disabled { opacity: .5; cursor: default; }

/* ---------- alerts / notices ---------- */
.ghms-alert {
  display: flex; align-items: flex-start; gap: 11px;
  padding: 13px 15px; border-radius: 14px;
  border: 1px solid transparent;
  font-size: 13.5px; line-height: 1.58; text-align: left;
}
.ghms-alert__icon { flex: none; margin-top: 2px; display: grid; place-items: center; }
.ghms-alert__body { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 2px; }
.ghms-alert__title { font-weight: 600; }
.ghms-alert__msg { overflow-wrap: anywhere; word-break: break-word; white-space: pre-wrap; }
.ghms-alert--danger { color: var(--ghms-ink); background: color-mix(in srgb, var(--ghms-red) 8%, transparent); border-color: color-mix(in srgb, var(--ghms-red) 22%, transparent); }
.ghms-alert--danger .ghms-alert__icon, .ghms-alert--danger .ghms-alert__title { color: var(--ghms-red-ink); }
.ghms-alert--info { color: var(--dsw-alias-label-secondary); background: color-mix(in srgb, var(--ghms-ink) 4%, transparent); border-color: var(--ghms-line-soft); }
.ghms-alert--info .ghms-alert__icon { color: var(--dsw-alias-label-secondary); }
.ghms-stack { display: flex; flex-direction: column; gap: 10px; }
.ghms-stack--top { margin-top: 12px; }
.ghms-card > .ghms-alert, .ghms-card > .ghms-stack { margin-top: 16px; }
.ghms-card > .ghms-stack > .ghms-alert { margin-top: 0; }
.ghms-card > .ghms-points + .ghms-alert, .ghms-card > .ghms-points + .ghms-stack { margin-top: 18px; }
.ghms-card > .ghms-alert + .ghms-stack { margin-top: 10px; }

/* ---------- authorize landing ---------- */
.ghms-points { list-style: none; margin: 0; padding: 14px 16px; display: flex; flex-direction: column; gap: 9px; border-radius: 16px; background: color-mix(in srgb, var(--ghms-ink) 4%, transparent); border: 1px solid var(--ghms-line-soft); }
.ghms-point { display: flex; align-items: flex-start; gap: 10px; font-size: 13.5px; line-height: 1.55; color: var(--dsw-alias-label-secondary); }
.ghms-point__check { flex: none; margin-top: 1px; width: 18px; height: 18px; border-radius: 50%; display: grid; place-items: center; color: var(--ghms-ok-ink); background: color-mix(in srgb, var(--ghms-prop) 17%, transparent); }
.ghms-point > span:last-child { min-width: 0; overflow-wrap: anywhere; }
.ghms-point > span:first-child { flex: none; }

/* ---------- fallback (popup blocked) ---------- */
.ghms-fallback {
  display: flex; align-items: flex-start; gap: 11px;
  margin-top: 16px; padding: 15px 16px;
  border-radius: 16px;
  background: color-mix(in srgb, var(--ghms-amber) 10%, transparent);
  border: 1px solid color-mix(in srgb, var(--ghms-amber) 30%, transparent);
  animation: ghms-rise .26s var(--ghms-ease) both;
}
.ghms-fallback__icon { flex: none; margin-top: 1px; color: var(--ghms-warn-ink); display: grid; place-items: center; }
.ghms-fallback__body { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 4px; }
.ghms-fallback__title { font-size: 14px; font-weight: 600; color: var(--ghms-ink); }
.ghms-fallback__text { font-size: 13px; line-height: 1.6; color: var(--dsw-alias-label-secondary); }
.ghms-fallback__actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }

/* ---------- progress rail ---------- */
.ghms-rail { list-style: none; margin: 4px 0 0; padding: 0; display: flex; gap: 7px; }
.ghms-rail__item { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 7px; font-size: 12px; font-weight: 600; line-height: 1.4; color: var(--dsw-alias-label-tertiary); transition: color .25s var(--ghms-ease); }
.ghms-rail__bar { height: 4px; border-radius: 999px; background: color-mix(in srgb, var(--ghms-ink) 9%, transparent); overflow: hidden; position: relative; }
.ghms-rail__label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ghms-rail__item--done { color: var(--dsw-alias-label-secondary); }
.ghms-rail__item--done .ghms-rail__bar { background: color-mix(in srgb, var(--ghms-prop) 72%, var(--dsw-alias-bg-base)); }
.ghms-rail__item--active { color: var(--ghms-ink); }
.ghms-rail__item--active .ghms-rail__bar { background: color-mix(in srgb, var(--ghms-link) 24%, transparent); }
.ghms-rail__item--active .ghms-rail__bar::after { content: ""; position: absolute; top: 0; bottom: 0; left: 0; width: 46%; border-radius: inherit; background: var(--ghms-link); animation: ghms-indeterminate 1.4s var(--ghms-ease) infinite; }
.ghms-rail + .ghms-actions, .ghms-rail + .ghms-fallback { margin-top: 20px; }

/* ---------- saved credentials strip ---------- */
.ghms-credpanel { padding: 12px; border-radius: 18px; }
.ghms-cred { display: flex; align-items: center; flex-wrap: wrap; gap: 12px 14px; padding: 10px 12px; border-radius: 13px; background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--ghms-line-soft); }
.ghms-cred__badge { flex: none; width: 38px; height: 38px; border-radius: 11px; display: grid; place-items: center; color: var(--ghms-ok-ink); background: color-mix(in srgb, var(--ghms-prop) 16%, transparent); }
.ghms-cred__main { flex: 1 1 200px; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.ghms-cred__label { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; font-size: 13px; font-weight: 600; color: var(--ghms-ink); }
.ghms-tag { display: inline-flex; align-items: center; height: 19px; padding: 0 8px; border-radius: 999px; font-size: 11px; font-weight: 600; letter-spacing: .01em; color: var(--ghms-ok-ink); background: color-mix(in srgb, var(--ghms-prop) 16%, transparent); }
.ghms-cred__value { font-family: ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace; font-size: 12.5px; line-height: 1.55; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.ghms-cred__hint { font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-tertiary); }

/* ---------- connected ---------- */
.ghms-success { padding-top: 36px; overflow: hidden; }
.ghms-success::before {
  content: ""; position: absolute; left: 50%; top: -120px; width: 460px; height: 280px; max-width: 130%;
  transform: translateX(-50%); pointer-events: none;
  background: radial-gradient(closest-side, color-mix(in srgb, var(--ghms-prop) 19%, transparent), transparent);
}
.ghms-success__inner { position: relative; display: flex; flex-direction: column; align-items: center; text-align: center; }
.ghms-halo {
  width: 88px; height: 88px; border-radius: 50%;
  display: grid; place-items: center;
  color: color-mix(in srgb, var(--ghms-prop) 86%, var(--ghms-ink));
  background: color-mix(in srgb, var(--ghms-prop) 13%, transparent);
  box-shadow: 0 0 0 10px color-mix(in srgb, var(--ghms-prop) 6%, transparent), inset 0 0 0 1px color-mix(in srgb, var(--ghms-prop) 24%, transparent);
  margin-bottom: 20px;
  animation: ghms-pop .52s var(--ghms-ease) both;
}
.ghms-success__title { margin: 0; font-size: 24px; line-height: 1.25; font-weight: 700; letter-spacing: -.024em; color: var(--ghms-ink); }
.ghms-success__desc { margin: 7px 0 0; max-width: 46ch; font-size: 14px; line-height: 1.62; color: var(--dsw-alias-label-secondary); }
.ghms-metrics { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: 10px; width: 100%; margin-top: 26px; text-align: left; }
.ghms-metric { display: flex; flex-direction: column; gap: 3px; min-width: 0; padding: 15px 18px 16px; border-radius: 16px; background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--ghms-line-soft); }
.ghms-metric__label { font-size: 12px; font-weight: 600; letter-spacing: .01em; color: var(--dsw-alias-label-secondary); }
.ghms-metric__value { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 8px; min-height: 38px; min-width: 0; }
.ghms-metric__num { font-size: 31px; line-height: 1.15; font-weight: 700; letter-spacing: -.03em; font-variant-numeric: tabular-nums; color: var(--ghms-ink); }
.ghms-metric__num--muted { color: var(--dsw-alias-label-tertiary); }
.ghms-metric__name { display: flex; align-items: center; gap: 7px; min-height: 38px; min-width: 0; font-size: 16px; font-weight: 600; letter-spacing: -.012em; color: var(--ghms-ink); overflow-wrap: anywhere; }
.ghms-metric__name .ghms-icon { color: var(--dsw-alias-label-secondary); }
.ghms-metric__hint { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-tertiary); }
.ghms-metric__skeleton { width: 64px; height: 26px; border-radius: 8px; }
.ghms-chipsblock { display: flex; flex-direction: column; align-items: center; width: 100%; margin-top: 14px; }
.ghms-chipsblock--left { align-items: flex-start; margin-top: 12px; }
.ghms-chips { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; max-width: 100%; }
.ghms-chips--left { justify-content: flex-start; }
.ghms-chip {
  display: inline-flex; align-items: center; max-width: 100%; height: 27px; padding: 0 10px;
  border-radius: 8px; border: 1px solid var(--ghms-line-soft);
  background: color-mix(in srgb, var(--ghms-ink) 4%, transparent);
  font-family: ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11.5px; line-height: 1; color: var(--dsw-alias-label-secondary);
}
.ghms-chip__text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 240px; }
.ghms-chip--more { font-family: inherit; font-size: 12px; font-weight: 600; color: var(--ghms-link-ink); background: color-mix(in srgb, var(--ghms-link) 8%, transparent); border-color: transparent; }
.ghms-endpoint {
  display: flex; align-items: center; flex-wrap: wrap; gap: 2px 10px;
  width: 100%; margin-top: 10px; padding: 9px 10px 9px 16px;
  border-radius: 14px; text-align: left;
  background: color-mix(in srgb, var(--ghms-ink) 3.5%, transparent);
  border: 1px solid var(--ghms-line-soft);
}
.ghms-endpoint__ident { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 600; color: var(--ghms-ink); white-space: nowrap; }
.ghms-endpoint__ident .ghms-icon { color: var(--dsw-alias-label-secondary); }
.ghms-endpoint__url { flex: 1 1 180px; min-width: 0; font-family: ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; line-height: 1.6; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }

/* ---------- inline disconnect confirmation ---------- */
.ghms-confirm {
  display: flex; align-items: center; flex-wrap: wrap; gap: 12px 16px;
  width: 100%; margin-top: 22px; padding: 14px 16px;
  border-radius: 16px; text-align: left;
  background: color-mix(in srgb, var(--ghms-red) 7%, transparent);
  border: 1px solid color-mix(in srgb, var(--ghms-red) 24%, transparent);
  animation: ghms-rise .22s var(--ghms-ease) both;
}
.ghms-confirm__copy { flex: 1 1 240px; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.ghms-confirm__title { font-size: 14px; font-weight: 600; color: var(--ghms-ink); }
.ghms-confirm__body { font-size: 12.5px; line-height: 1.58; color: var(--dsw-alias-label-secondary); }
.ghms-confirm__btns { display: flex; flex-wrap: wrap; gap: 8px; }

/* ---------- tools strip (non-connected states) ---------- */
.ghms-toolscard { padding: 20px 24px; }
.ghms-toolstrip__row { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 14px; }
.ghms-toolstrip__label { display: inline-flex; align-items: center; gap: 8px; font-size: 13.5px; font-weight: 600; color: var(--ghms-ink); }
.ghms-toolstrip__label .ghms-icon { color: var(--dsw-alias-label-secondary); }
.ghms-toolstrip__count { display: inline-flex; align-items: baseline; gap: 5px; font-size: 22px; line-height: 1.2; font-weight: 700; letter-spacing: -.02em; font-variant-numeric: tabular-nums; color: var(--ghms-ink); }
.ghms-toolstrip__unit { font-size: 12px; font-weight: 500; letter-spacing: 0; color: var(--dsw-alias-label-secondary); }
.ghms-toolstrip__state { display: inline-flex; align-items: center; gap: 7px; font-size: 12.5px; color: var(--dsw-alias-label-secondary); }

/* ---------- footer ---------- */
.ghms-footer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 18px; padding: 0 6px 10px; font-size: 12px; line-height: 1.6; color: var(--dsw-alias-label-tertiary); }
.ghms-footer__privacy { display: flex; align-items: flex-start; gap: 8px; margin: 0; flex: 1 1 300px; min-width: 0; }
.ghms-footer__privacy .ghms-icon { flex: none; margin-top: 2px; color: var(--ghms-ok-ink); }
.ghms-footer__meta { display: inline-flex; align-items: center; gap: 8px; margin-left: auto; white-space: nowrap; }
.ghms-footer__dot { width: 3px; height: 3px; border-radius: 50%; background: currentColor; opacity: .7; }
.ghms-footer__ver { font-variant-numeric: tabular-nums; }

/* ---------- loading skeleton / spinner ---------- */
.ghms-skel {
  border-radius: 10px;
  background: linear-gradient(100deg, color-mix(in srgb, var(--ghms-ink) 6%, transparent) 22%, color-mix(in srgb, var(--ghms-ink) 11%, transparent) 40%, color-mix(in srgb, var(--ghms-ink) 6%, transparent) 58%);
  background-size: 220% 100%;
  animation: ghms-shimmer 1.5s linear infinite;
}
.ghms-skelcard { display: flex; flex-direction: column; }
.ghms-skelsplit { display: flex; flex-wrap: wrap; gap: 10px; }
.ghms-skel__text { display: flex; align-items: center; gap: 9px; margin: 22px 0 4px; font-size: 13px; color: var(--dsw-alias-label-secondary); }
.ghms-fatal .ghms-actions { margin-top: 4px; }
.ghms-spin {
  flex: none; display: inline-block; width: 18px; height: 18px; border-radius: 50%;
  border: 2px solid color-mix(in srgb, currentColor 26%, transparent);
  border-top-color: currentColor;
  animation: ghms-spin .8s linear infinite;
}
.ghms-spin--sm { width: 13px; height: 13px; border-width: 1.6px; }
.ghms-spin--lg { width: 22px; height: 22px; border-width: 2.4px; }

/* ---------- keyframes ---------- */
@keyframes ghms-rise { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
@keyframes ghms-spin { to { transform: rotate(360deg); } }
@keyframes ghms-breathe { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: .5; transform: scale(.8); } }
@keyframes ghms-shimmer { from { background-position: 120% 0; } to { background-position: -120% 0; } }
@keyframes ghms-indeterminate { 0% { left: -46%; } 100% { left: 100%; } }
@keyframes ghms-pop { 0% { opacity: 0; transform: scale(.72); } 60% { opacity: 1; transform: scale(1.04); } 100% { opacity: 1; transform: scale(1); } }

/* ---------- responsive ---------- */
@media (max-width: 640px) {
  .ghms-root { gap: 16px; }
  .ghms-hero { align-items: flex-start; }
  .ghms-hero__main { flex-basis: 100%; align-items: flex-start; gap: 14px; }
  .ghms-tile { width: 54px; height: 54px; border-radius: 15px; }
  .ghms-hero__pill { margin-left: 68px; }
  .ghms-steps { padding: 4px; gap: 2px; }
  .ghms-step { justify-content: center; gap: 6px; padding: 8px 4px; }
  .ghms-step__dot { width: 22px; height: 22px; }
  .ghms-step__label { white-space: normal; overflow: visible; text-overflow: clip; line-height: 1.25; }
  .ghms-card { padding: 22px 18px; border-radius: 20px; }
  .ghms-success { padding-top: 28px; }
  .ghms-toolscard { padding: 16px 18px; }
  .ghms-guide__item { padding-left: 42px; }
  .ghms-guide__item:not(:last-child)::after { left: 15.5px; }
  .ghms-metrics { grid-template-columns: minmax(0, 1fr); }
  .ghms-actions { align-items: stretch; }
  .ghms-actions > .ghms-btn,
  .ghms-actions--split > .ghms-btn,
  .ghms-actions__group { width: 100%; }
  .ghms-actions__group { flex-direction: column; align-items: stretch; }
  .ghms-actions__group > .ghms-btn { width: 100%; }
  .ghms-form .ghms-actions > .ghms-btn { width: 100%; }
  .ghms-confirm__btns { width: 100%; }
  .ghms-confirm__btns > .ghms-btn { flex: 1 1 0; }
  .ghms-chip__text { max-width: 150px; }
  .ghms-endpoint { padding-left: 13px; }
  .ghms-rail__label { font-size: 11.5px; }
  .ghms-fallback__actions > .ghms-btn { flex: 1 1 auto; }
}

/* ---------- reduced motion ---------- */
@media (prefers-reduced-motion: reduce) {
  .ghms-root *, .ghms-root *::before, .ghms-root *::after {
    animation-duration: .001ms !important;
    animation-delay: 0s !important;
    animation-iteration-count: 1 !important;
    transition-duration: .001ms !important;
    scroll-behavior: auto !important;
  }
  .ghms-root .ghms-spin { animation: ghms-spin 1.8s linear infinite !important; }
  .ghms-root .ghms-rail__item--active .ghms-rail__bar::after { animation: none !important; left: 0; width: 100%; opacity: .55; }
  .ghms-root .ghms-skel { animation: none !important; background: color-mix(in srgb, var(--ghms-ink) 8%, transparent); }
  .ghms-root .ghms-pill--progress .ghms-pill__dot { animation: none !important; }
}
`;

    /* ------------------------------------------------------------------ */
    /* Small helpers                                                       */
    /* ------------------------------------------------------------------ */
    const ICONS = {
      check: [['path', { d: 'M5 12.5l4.5 4.5L19 7.5' }]],
      copy: [['rect', { x: 9, y: 9, width: 11, height: 11, rx: 2.5 }], ['path', { d: 'M5 15V6.5A2.5 2.5 0 0 1 7.5 4H16' }]],
      eye: [['path', { d: 'M2.6 12S6.1 5.6 12 5.6 21.4 12 21.4 12 17.9 18.4 12 18.4 2.6 12 2.6 12Z' }], ['circle', { cx: 12, cy: 12, r: 3.1 }]],
      'eye-off': [['path', { d: 'M4 4l16 16' }], ['path', { d: 'M9.9 6C10.6 5.8 11.3 5.6 12 5.6c5.9 0 9.4 6.4 9.4 6.4a17 17 0 0 1-2.8 3.7' }], ['path', { d: 'M6.2 7.7A16.6 16.6 0 0 0 2.6 12s3.5 6.4 9.4 6.4c1.6 0 3-.4 4.2-1' }], ['path', { d: 'M9.9 9.9a3 3 0 0 0 4.2 4.2' }]],
      external: [['path', { d: 'M14 4.5h5.5V10' }], ['path', { d: 'M19.5 4.5l-9 9' }], ['path', { d: 'M18 14v4.2a1.8 1.8 0 0 1-1.8 1.8H5.8A1.8 1.8 0 0 1 4 18.2V7.8A1.8 1.8 0 0 1 5.8 6H10' }]],
      alert: [['path', { d: 'M12 3.8 21.6 19.6H2.4L12 3.8Z' }], ['path', { d: 'M12 10v4.2' }], ['path', { d: 'M12 17.1h.01' }]],
      info: [['circle', { cx: 12, cy: 12, r: 8.6 }], ['path', { d: 'M12 11v5.2' }], ['path', { d: 'M12 7.9h.01' }]],
      lock: [['rect', { x: 5, y: 10.5, width: 14, height: 9.6, rx: 2.8 }], ['path', { d: 'M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5' }], ['path', { d: 'M12 14.4v2' }]],
      shield: [['path', { d: 'M12 3.2l7.2 2.9v5.3c0 4.4-2.9 7.8-7.2 9.3-4.3-1.5-7.2-4.9-7.2-9.3V6.1L12 3.2Z' }], ['path', { d: 'M8.8 12.1l2.2 2.2 4.2-4.4' }]],
      refresh: [['path', { d: 'M20 11.5a8 8 0 0 0-14.2-4.6L4.2 8.6' }], ['path', { d: 'M4.2 4.4v4.2h4.2' }], ['path', { d: 'M4 12.5a8 8 0 0 0 14.2 4.6l1.6-1.7' }], ['path', { d: 'M19.8 19.6v-4.2h-4.2' }]],
      key: [['circle', { cx: 7.6, cy: 15.6, r: 3.4 }], ['path', { d: 'M10.1 13.1 19 4.2' }], ['path', { d: 'M15.6 7.6l2.4 2.4' }], ['path', { d: 'M18.2 5l2 2' }]],
      branch: [['circle', { cx: 6.5, cy: 5.5, r: 2.2 }], ['circle', { cx: 6.5, cy: 18.5, r: 2.2 }], ['circle', { cx: 17.5, cy: 8, r: 2.2 }], ['path', { d: 'M6.5 7.7v8.6' }], ['path', { d: 'M17.5 10.2c0 3.8-5.4 3.4-11 5' }]],
      clock: [['circle', { cx: 12, cy: 12, r: 8.5 }], ['path', { d: 'M12 7.5V12l3 2' }]],
      power: [['path', { d: 'M12 4v8' }], ['path', { d: 'M7.2 7.2a6.8 6.8 0 1 0 9.6 0' }]],
      edit: [['path', { d: 'M4.2 19.8l4.4-1L19 8.4a2 2 0 0 0 0-2.8l-.6-.6a2 2 0 0 0-2.8 0L5.2 15.4l-1 4.4Z' }], ['path', { d: 'M13.8 6.8l3.4 3.4' }]],
      close: [['path', { d: 'M6 6l12 12M18 6 6 18' }]]
    };

    function Icon(props) {
      const nodes = ICONS[props.name] || [];
      return h('svg', {
        viewBox: '0 0 24 24',
        width: props.size || 18,
        height: props.size || 18,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: props.strokeWidth || 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
        focusable: 'false',
        className: props.className ? 'ghms-icon ' + props.className : 'ghms-icon'
      }, nodes.map(function (node, i) {
        return h(node[0], Object.assign({ key: i }, node[1]));
      }));
    }

    /* Original app mark: a key whose shaft doubles as a rising spark. */
    function AppMark(props) {
      const size = props.size || 38;
      return h('svg', {
        viewBox: '0 0 40 40', width: size, height: size, fill: 'none',
        'aria-hidden': 'true', focusable: 'false', className: 'ghms-mark'
      },
        h('circle', { cx: 13, cy: 25.5, r: 5.2, stroke: 'currentColor', strokeWidth: 2.6 }),
        h('path', { d: 'M16.9 21.6 29.4 9.1', stroke: 'currentColor', strokeWidth: 2.6, strokeLinecap: 'round' }),
        h('path', { d: 'M23.4 15.6l4.2 4.2', stroke: 'currentColor', strokeWidth: 2.6, strokeLinecap: 'round' }),
        h('path', { d: 'M31.2 3.6c.5 2.4 1.3 3.2 3.7 3.7-2.4.5-3.2 1.3-3.7 3.7-.5-2.4-1.3-3.2-3.7-3.7 2.4-.5 3.2-1.3 3.7-3.7Z', fill: 'currentColor' })
      );
    }

    function maskClientId(id) {
      const s = String(id || '');
      if (!s) return '';
      if (s.length <= 4) return '\u2022\u2022\u2022\u2022';
      if (s.length <= 10) return s.slice(0, 2) + '\u2022\u2022\u2022\u2022' + s.slice(-2);
      return s.slice(0, 4) + '\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022' + s.slice(-4);
    }

    function errMessage(e) {
      if (e && typeof e.message === 'string') return e.message;
      if (typeof e === 'string') return e;
      return '';
    }

    async function requestJson(path, body) {
      const init = { method: 'GET', cache: 'no-store', headers: { Accept: 'application/json' } };
      if (body !== undefined) {
        init.method = 'POST';
        init.headers['Content-Type'] = 'application/json';
        init.body = JSON.stringify(body);
      }
      const res = await fetch(API_BASE + path, init);
      let data = null;
      try { data = await res.json(); } catch (e) { data = null; }
      const payload = (data && typeof data === 'object') ? data : null;
      if (!res.ok || !payload || payload.ok !== true) {
        let msg = '';
        if (payload) {
          if (typeof payload.error === 'string' && payload.error) msg = payload.error;
          else if (typeof payload.message === 'string' && payload.message) msg = payload.message;
        }
        const err = new Error(msg);
        err.httpStatus = res.status;
        throw err;
      }
      return payload;
    }

    function fallbackCopy(text) {
      let ta = null;
      try {
        ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '0';
        ta.style.left = '-9999px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, text.length);
        const ok = document.execCommand('copy');
        return !!ok;
      } catch (e) {
        return false;
      } finally {
        if (ta && ta.parentNode) ta.parentNode.removeChild(ta);
      }
    }

    /* ------------------------------------------------------------------ */
    /* Presentational pieces                                               */
    /* ------------------------------------------------------------------ */
    function ErrorAlert(props) {
      const t = props.t;
      const raw = props.message === null || props.message === undefined ? '' : String(props.message).trim();
      return h('div', { className: 'ghms-alert ghms-alert--danger', role: 'alert' },
        h('span', { className: 'ghms-alert__icon' }, h(Icon, { name: 'alert', size: 18 })),
        h('div', { className: 'ghms-alert__body' },
          props.titleKey ? h('span', { className: 'ghms-alert__title' }, t(props.titleKey)) : null,
          h('span', { className: 'ghms-alert__msg' }, raw || t(props.fallbackKey || 'genericError'))
        )
      );
    }

    function InfoAlert(props) {
      return h('div', { className: 'ghms-alert ghms-alert--info', role: 'status' },
        h('span', { className: 'ghms-alert__icon' }, h(Icon, { name: 'info', size: 18 })),
        h('div', { className: 'ghms-alert__body' }, h('span', { className: 'ghms-alert__msg' }, props.text))
      );
    }

    function Rail(props) {
      const t = props.t;
      const keys = ['phaseAuthorize', 'phaseExchange', 'phaseConnect', 'phaseProbe'];
      return h('ol', { className: 'ghms-rail', 'aria-label': t('railLabel') },
        keys.map(function (k, i) {
          const state = i < props.active ? 'done' : (i === props.active ? 'active' : 'upcoming');
          return h('li', {
            key: k,
            className: 'ghms-rail__item ghms-rail__item--' + state,
            'aria-current': state === 'active' ? 'step' : undefined
          },
            h('span', { className: 'ghms-rail__bar', 'aria-hidden': 'true' }),
            h('span', { className: 'ghms-rail__label' }, t(k))
          );
        })
      );
    }

    /* Credential form (used for first-time setup and for editing saved values). */
    function CredentialForm(props) {
      const t = props.t;
      const prefix = props.idPrefix || 'cred';
      const [clientId, setClientId] = useState(props.initialClientId || '');
      const [secret, setSecret] = useState('');
      const [showSecret, setShowSecret] = useState(false);
      const busy = !!props.busy;
      const secretSaved = !!props.secretSaved;
      const idInputId = 'ghms-' + prefix + '-client-id';
      const secretInputId = 'ghms-' + prefix + '-client-secret';
      const hintId = 'ghms-' + prefix + '-client-secret-hint';
      const canSubmit = clientId.trim().length > 0 && (secretSaved || secret.trim().length > 0) && !busy;

      function touched() {
        if (props.onChange) props.onChange();
      }
      function submit(ev) {
        ev.preventDefault();
        if (busy) return;
        if (!clientId.trim() || (!secretSaved && !secret.trim())) {
          if (props.onInvalid) props.onInvalid();
          return;
        }
        props.onSubmit(clientId.trim(), secret.trim());
      }

      return h('form', { className: 'ghms-form', onSubmit: submit, autoComplete: 'off', noValidate: true },
        h('div', { className: 'ghms-field' },
          h('div', { className: 'ghms-labelrow' },
            h('label', { className: 'ghms-label', htmlFor: idInputId }, t('clientIdLabel'))),
          h('input', {
            id: idInputId, className: 'ghms-input', type: 'text',
            value: clientId,
            onChange: function (e) { setClientId(e.target.value); touched(); },
            placeholder: t('clientIdPlaceholder'),
            autoComplete: 'off', autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false,
            disabled: busy, readOnly: busy, 'aria-required': 'true'
          })
        ),
        h('div', { className: 'ghms-field' },
          h('div', { className: 'ghms-labelrow' },
            h('label', { className: 'ghms-label', htmlFor: secretInputId }, t('clientSecretLabel'))),
          h('div', { className: 'ghms-inputwrap' },
            h('input', {
              id: secretInputId,
              className: 'ghms-input ghms-input--secret' + (showSecret ? '' : ' ghms-input--mono'),
              type: showSecret ? 'text' : 'password',
              value: secret,
              onChange: function (e) { setSecret(e.target.value); touched(); },
              placeholder: t(secretSaved ? 'clientSecretPlaceholderSaved' : 'clientSecretPlaceholderNew'),
              autoComplete: 'off', autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false,
              disabled: busy, readOnly: busy,
              'aria-required': secretSaved ? undefined : 'true',
              'aria-describedby': secretSaved ? hintId : undefined
            }),
            h('button', {
              type: 'button',
              className: 'ghms-iconbtn ghms-input__toggle',
              onClick: function () { setShowSecret(function (v) { return !v; }); },
              'aria-label': t(showSecret ? 'hideSecret' : 'showSecret'),
              'aria-pressed': showSecret,
              title: t(showSecret ? 'hideSecret' : 'showSecret'),
              disabled: busy
            },
              h('svg', { viewBox: '0 0 24 24', width: 18, height: 18, fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true', focusable: 'false' },
                (ICONS[showSecret ? 'eye-off' : 'eye'] || []).map(function (node, i) {
                  return h(node[0], Object.assign({ key: i }, node[1]));
                }))
            )
          ),
          secretSaved ? h('p', { className: 'ghms-fieldhint', id: hintId }, t('clientSecretKeepHint')) : null
        ),
        props.error ? h(ErrorAlert, { t: t, message: props.error.message, fallbackKey: props.error.key || 'genericError' }) : null,
        h('div', { className: 'ghms-actions' },
          h('button', {
            type: 'submit',
            className: 'ghms-btn ghms-btn--primary ghms-btn--lg',
            disabled: !canSubmit,
            'aria-busy': busy ? 'true' : undefined
          },
            busy ? h('span', { className: 'ghms-spin', 'aria-hidden': 'true' }) : h(Icon, { name: 'key', size: 17 }),
            h('span', null, busy ? t('saving') : t(props.submitLabelKey || 'saveContinue'))
          ),
          props.onCancel ? h('button', {
            type: 'button', className: 'ghms-btn ghms-btn--quiet ghms-btn--lg',
            onClick: props.onCancel, disabled: busy
          }, t('cancel')) : null
        )
      );
    }

    /* ------------------------------------------------------------------ */
    /* Dictionaries                                                        */
    /* ------------------------------------------------------------------ */
    const zh = {
      eyebrow: 'DeepSeek Harness 插件',
      title: '连接 GitHub',
      subtitle: '使用你自己的 GitHub OAuth App，把 GitHub 官方 MCP 服务器接入 DeepSeek Harness。只需设置一次。',
      stepsLabel: '连接步骤',
      pillConnected: '已连接',
      pillVerifying: '已连接 · 正在验证',
      pillInProgress: '进行中',
      pillAttention: '需要处理',
      pillDisabled: '已停用',
      pillNotConnected: '未连接',
      stepOauth: 'OAuth 应用',
      stepAuthorize: 'GitHub 授权',
      stepComplete: '连接完成',
      stepStateDone: '已完成',
      stepStateCurrent: '当前步骤',
      stepStateUpcoming: '未开始',
      loadingStatus: '正在读取连接状态…',
      backendDownTitle: '无法连接到插件后端',
      backendDownHint: '请确认插件已启用并正常运行，然后重试。',
      retry: '重试',
      savedOk: '已保存',
      disconnectedOk: '已断开连接',
      copyFailed: '复制失败，请手动选择并复制。',
      genericError: '插件返回了错误，请稍后重试。',

      setupTitle: '配置 GitHub OAuth App',
      setupLead: '插件通过你自己的 GitHub OAuth App 获得授权。这是一次性设置，凭据只会保存在本机。',
      inst1Title: '在 GitHub 上新建 OAuth App',
      inst1Body: '登录 GitHub 后，依次进入 Settings → Developer settings → OAuth Apps，然后点击 New OAuth App。也可以直接打开创建页面。',
      openGithubNew: '打开 GitHub 创建页',
      inst2Title: '填写应用信息',
      homepageLabel: 'Homepage URL（主页地址）',
      homepageHint: '任意填写即可，例如',
      callbackLabel: 'Authorization callback URL（授权回调地址）',
      callbackHint: '必须与下方地址完全一致，否则 GitHub 会拒绝授权。',
      callbackFixedHint: '回调地址固定使用本机端口，插件运行时会自动监听。',
      inst3Title: '粘贴应用凭据',
      inst3Body: '在 OAuth App 页面复制 Client ID，生成并复制一个 Client Secret，然后粘贴到下方。',
      copyCallbackAria: '复制授权回调地址',
      copyEndpointAria: '复制 MCP 端点地址',
      copyLinkAria: '复制授权链接',
      clientIdLabel: 'Client ID',
      clientIdPlaceholder: '粘贴 GitHub 上的 Client ID',
      clientSecretLabel: 'Client Secret',
      clientSecretPlaceholderNew: '生成后立即复制，仅显示一次',
      clientSecretPlaceholderSaved: '已安全保存，留空表示不更改',
      clientSecretKeepHint: '留空将继续使用已保存的 Client Secret。',
      showSecret: '显示 Client Secret',
      hideSecret: '隐藏 Client Secret',
      saveContinue: '保存并继续',
      saving: '正在保存…',
      saveChanges: '保存修改',
      cancel: '取消',
      formMissing: '请填写 Client ID 和 Client Secret。',

      credLabel: 'OAuth App 凭据',
      credSavedTag: '已保存',
      credSecretState: 'Client Secret 已安全保存，留空表示不更改',
      edit: '修改',
      editTitle: '修改 OAuth App 凭据',
      editLead: '更新后会使用新的应用凭据。Client Secret 留空则继续使用已保存的值。',

      authTitle: '授权 GitHub 账号',
      authLead: '点击下方按钮，将在新标签页打开 GitHub。批准访问后，本页面会自动保存连接并验证可用工具。',
      authorizeCta: '使用 GitHub 授权',
      authorizeOpening: '正在打开 GitHub…',
      authHintNewTab: '会在新标签页中打开 GitHub，授权完成后本页自动更新。',
      assurance1: '连接 GitHub 官方 MCP 服务器',
      assurance2: '访问令牌只保存在本机 DSH 凭据库',
      assurance3: '随时可以断开连接',
      cancelledNote: '上次授权已取消，随时可以重新开始。',
      unknownBody: 'DSH 暂时无法读取连接器列表。可以稍后重新检测。',
      authorizeFailedTitle: '无法开始授权',
      authMissingUrl: '插件没有返回授权地址，请重试。',

      popupBlockedTitle: '新标签页没有自动打开',
      popupBlockedBody: '浏览器可能拦截了弹出窗口。请点击下方按钮打开 GitHub 授权页，或复制链接到浏览器中打开。',
      openAuthPage: '打开 GitHub 授权页',
      copyLink: '复制链接',
      copied: '已复制',

      waitingTitle: '等待 GitHub 授权',
      waitingBody: '已在新标签页打开 GitHub，请在浏览器中完成授权后回到这里。',
      phaseAuthorize: '在 GitHub 批准',
      phaseExchange: '交换令牌',
      phaseConnect: '保存连接',
      phaseProbe: '验证工具',
      railLabel: '授权进度',
      flowExchangeTitle: '正在交换访问令牌…',
      flowExchangeBody: 'GitHub 已批准访问，正在安全地换取访问令牌。',
      flowConnectTitle: '正在保存连接…',
      flowConnectBody: '正在把 GitHub MCP 服务器加入 DSH 连接器并启动它。',
      flowRetryTitle: 'DSH 正在更新配置，自动重试中…',
      flowRetryBody: '另一个插件操作正占用配置写入锁。插件会自动重试保存，无需重复点击授权；通常几十秒内完成。',
      flowProbeTitle: '正在验证可用工具…',
      flowProbeBody: '连接已建立，正在向 GitHub 查询可用的工具列表。',
      flowEstablishTitle: '正在建立连接…',
      flowEstablishBody: '正在启动 GitHub MCP 服务器并验证工具，本页面会自动更新。',
      progressAutoHint: '请保持此页面打开，完成后会自动进入下一步。',
      reopenAuth: '重新打开授权页',
      cancelAuth: '取消授权',
      cancelling: '正在取消…',

      flowErrorTitle: '授权未完成',
      flowErrorFallback: '授权失败，请重试。',
      connFailedTitle: '连接未能建立',
      connFailedBody: 'GitHub 授权可能已完成，但 DSH 无法启动 GitHub MCP 服务器。可以重新授权，或先重新检测。',
      connErrorFallback: '连接器未能启动，请稍后重试。',
      retryAuth: '重试授权',
      reauthorize: '重新授权',

      offTitle: 'GitHub 连接已停用',
      offBody: '连接器 github-mcp 目前处于停用状态。重新授权即可再次启用并验证工具。',
      enableReauth: '启用并重新授权',

      recheck: '重新检测',
      rechecking: '正在检测…',
      probeFailedTitle: '重新检测失败',

      connectedTitle: 'GitHub 已连接',
      connectedBody: '一切就绪。DeepSeek Harness 现在可以调用 GitHub MCP 提供的工具了。',
      metricToolsLabel: '已发现可用工具',
      metricToolsHintReady: '已通过 GitHub MCP 验证',
      metricToolsHintLoading: '正在验证…',
      metricToolsHintIdle: '等待验证…',
      metricToolsHintError: '暂时无法验证',
      metricServerLabel: 'MCP 服务器',
      metricServerHint: '已连接并已启用',
      toolsChipsLabel: '部分工具名称',
      moreToolsSuffix: '更多',
      toolsErrorTitle: '无法验证工具',
      toolsErrorFallback: '未能获取工具列表，请稍后重试。',

      disconnect: '断开连接',
      disconnecting: '正在断开…',
      confirmDisconnectTitle: '确定断开连接吗？',
      confirmDisconnectBody: '连接器 github-mcp 会被移除，访问令牌将尽量撤销。你可以随时重新授权。',
      disconnectFailedTitle: '断开连接失败',

      toolsStripTitle: '当前可用的工具',
      toolsCountSuffix: '个',

      footerPrivacy: 'OAuth 凭据仅保存在本机 DSH 凭据库，不会写入插件配置或上传。',
      footerVersion: '版本',

      liveBackendDown: '无法连接到插件后端。',
      liveNeedSetup: '第一步：配置 GitHub OAuth App。',
      liveReadyToAuthorize: '已保存 OAuth App 凭据，下一步：授权 GitHub。',
      liveWaiting: '正在等待 GitHub 授权。',
      liveConnected: 'GitHub 已连接。',
      liveConnectedTools: 'GitHub 已连接，可用工具已就绪。',
      liveFlowError: '授权未完成，请重试。',
      liveConnFailed: '连接未能建立。',
      liveOff: 'GitHub 连接已停用。',
      liveVerifyingTools: '正在验证可用工具。'
    };

    const en = {
      eyebrow: 'DeepSeek Harness plugin',
      title: 'Connect GitHub',
      subtitle: 'Bring the official GitHub MCP server into DeepSeek Harness with your own GitHub OAuth App. It only takes a minute.',
      stepsLabel: 'Setup steps',
      pillConnected: 'Connected',
      pillVerifying: 'Connected · verifying',
      pillInProgress: 'In progress',
      pillAttention: 'Needs attention',
      pillDisabled: 'Turned off',
      pillNotConnected: 'Not connected',
      stepOauth: 'OAuth App',
      stepAuthorize: 'GitHub authorization',
      stepComplete: 'All connected',
      stepStateDone: 'completed',
      stepStateCurrent: 'current step',
      stepStateUpcoming: 'not started',
      loadingStatus: 'Checking connection status…',
      backendDownTitle: "Can't reach the plugin backend",
      backendDownHint: 'Make sure the plugin is enabled and running, then try again.',
      retry: 'Try again',
      savedOk: 'Saved',
      disconnectedOk: 'Disconnected',
      copyFailed: "Couldn't copy automatically. Please select the text and copy it manually.",
      genericError: 'The plugin returned an error. Please try again.',

      setupTitle: 'Set up a GitHub OAuth App',
      setupLead: 'The plugin authorizes through your own GitHub OAuth App. This is a one-time setup, and the credentials stay on this device.',
      inst1Title: 'Create a new OAuth App on GitHub',
      inst1Body: 'Sign in to GitHub, then go to Settings → Developer settings → OAuth Apps and click New OAuth App. Or open the creation page directly.',
      openGithubNew: 'Open the GitHub setup page',
      inst2Title: 'Fill in the application details',
      homepageLabel: 'Homepage URL',
      homepageHint: 'Anything works, for example',
      callbackLabel: 'Authorization callback URL',
      callbackHint: 'This must match the address below exactly, or GitHub will reject the authorization.',
      callbackFixedHint: 'The callback uses a fixed local port that the plugin listens on automatically while it runs.',
      inst3Title: 'Paste your app credentials',
      inst3Body: 'Copy the Client ID from your OAuth App page, generate a Client Secret, and paste both below.',
      copyCallbackAria: 'Copy the authorization callback URL',
      copyEndpointAria: 'Copy the MCP endpoint URL',
      copyLinkAria: 'Copy the authorization link',
      clientIdLabel: 'Client ID',
      clientIdPlaceholder: 'Paste the Client ID from GitHub',
      clientSecretLabel: 'Client Secret',
      clientSecretPlaceholderNew: "Generate it and copy it right away — it's shown only once",
      clientSecretPlaceholderSaved: 'Saved securely — leave blank to keep it',
      clientSecretKeepHint: 'Leave this blank to keep using the saved Client Secret.',
      showSecret: 'Show Client Secret',
      hideSecret: 'Hide Client Secret',
      saveContinue: 'Save and continue',
      saving: 'Saving…',
      saveChanges: 'Save changes',
      cancel: 'Cancel',
      formMissing: 'Enter both the Client ID and the Client Secret.',

      credLabel: 'OAuth App credentials',
      credSavedTag: 'Saved',
      credSecretState: 'Client Secret stored securely. Leave it blank to keep it.',
      edit: 'Edit',
      editTitle: 'Edit OAuth App credentials',
      editLead: 'The new app credentials will be used from now on. Leave Client Secret blank to keep the saved value.',

      authTitle: 'Authorize your GitHub account',
      authLead: 'Click the button below to open GitHub in a new tab. After you approve access, this page saves the connection and verifies the available tools automatically.',
      authorizeCta: 'Authorize with GitHub',
      authorizeOpening: 'Opening GitHub…',
      authHintNewTab: 'Opens GitHub in a new tab. This page updates automatically once you approve.',
      assurance1: 'Connects to the official GitHub MCP server',
      assurance2: 'The access token stays in your local DSH credential store',
      assurance3: 'You can disconnect at any time',
      cancelledNote: 'The last authorization was cancelled. Start again whenever you are ready.',
      unknownBody: "DSH can't read the connector list right now. Try checking again in a moment.",
      authorizeFailedTitle: "Couldn't start authorization",
      authMissingUrl: "The plugin didn't return an authorization URL. Please try again.",

      popupBlockedTitle: "The new tab didn't open automatically",
      popupBlockedBody: 'Your browser may have blocked the pop-up. Use the button below to open the GitHub authorization page, or copy the link into your browser.',
      openAuthPage: 'Open the GitHub authorization page',
      copyLink: 'Copy link',
      copied: 'Copied',

      waitingTitle: 'Waiting for GitHub authorization',
      waitingBody: 'GitHub is open in a new tab. Complete the authorization there and come back to this page.',
      phaseAuthorize: 'Approve on GitHub',
      phaseExchange: 'Exchange token',
      phaseConnect: 'Save connection',
      phaseProbe: 'Verify tools',
      railLabel: 'Authorization progress',
      flowExchangeTitle: 'Exchanging the access token…',
      flowExchangeBody: 'GitHub approved the request. Securely exchanging it for an access token.',
      flowConnectTitle: 'Saving the connection…',
      flowConnectBody: 'Adding the GitHub MCP server to DSH Connectors and starting it.',
      flowRetryTitle: 'DSH is updating its configuration — retrying automatically…',
      flowRetryBody: 'Another plugin operation is holding the configuration lock. This plugin will retry saving on its own, with no need to authorize again; it usually finishes within a minute.',
      flowProbeTitle: 'Verifying available tools…',
      flowProbeBody: 'The connection is up. Asking GitHub which tools are available.',
      flowEstablishTitle: 'Establishing the connection…',
      flowEstablishBody: 'Starting the GitHub MCP server and verifying its tools. This page updates automatically.',
      progressAutoHint: "Keep this page open — it moves on automatically when it's finished.",
      reopenAuth: 'Reopen the authorization page',
      cancelAuth: 'Cancel authorization',
      cancelling: 'Cancelling…',

      flowErrorTitle: "Authorization didn't finish",
      flowErrorFallback: 'Authorization failed. Please try again.',
      connFailedTitle: "The connection couldn't be established",
      connFailedBody: "GitHub may have approved the request, but DSH couldn't start the GitHub MCP server. Try authorizing again, or re-check first.",
      connErrorFallback: "The connector couldn't start. Please try again in a moment.",
      retryAuth: 'Try authorizing again',
      reauthorize: 'Authorize again',

      offTitle: 'The GitHub connection is turned off',
      offBody: 'The github-mcp connector is currently disabled. Authorize again to re-enable it and verify its tools.',
      enableReauth: 'Enable and authorize again',

      recheck: 'Re-check',
      rechecking: 'Checking…',
      probeFailedTitle: 'Re-check failed',

      connectedTitle: 'GitHub is connected',
      connectedBody: "You're all set. DeepSeek Harness can now use the tools provided by GitHub MCP.",
      metricToolsLabel: 'Tools discovered',
      metricToolsHintReady: 'Verified via GitHub MCP',
      metricToolsHintLoading: 'Verifying…',
      metricToolsHintIdle: 'Waiting to verify…',
      metricToolsHintError: "Couldn't verify right now",
      metricServerLabel: 'MCP server',
      metricServerHint: 'Connected and enabled',
      toolsChipsLabel: 'Some of the tool names',
      moreToolsSuffix: 'more',
      toolsErrorTitle: "Couldn't verify the tools",
      toolsErrorFallback: "Couldn't retrieve the tool list. Please try again.",

      disconnect: 'Disconnect',
      disconnecting: 'Disconnecting…',
      confirmDisconnectTitle: 'Disconnect GitHub?',
      confirmDisconnectBody: 'The github-mcp connector will be removed and the access token revoked where possible. You can authorize again at any time.',
      disconnectFailedTitle: "Couldn't disconnect",

      toolsStripTitle: 'Currently available tools',
      toolsCountSuffix: 'tools',

      footerPrivacy: 'OAuth credentials stay in your local DSH credential store. They are never written to plugin settings or uploaded.',
      footerVersion: 'Version',

      liveBackendDown: "Can't reach the plugin backend.",
      liveNeedSetup: 'Step 1: set up your GitHub OAuth App.',
      liveReadyToAuthorize: 'OAuth App credentials saved. Next: authorize GitHub.',
      liveWaiting: 'Waiting for GitHub authorization.',
      liveConnected: 'GitHub is connected.',
      liveConnectedTools: 'GitHub is connected and the tools are ready.',
      liveFlowError: "Authorization didn't finish. Please try again.",
      liveConnFailed: "The connection couldn't be established.",
      liveOff: 'The GitHub connection is turned off.',
      liveVerifyingTools: 'Verifying available tools.'
    };

    /* ------------------------------------------------------------------ */
    /* Main panel                                                          */
    /* ------------------------------------------------------------------ */
    function SetupPanel(props) {
      const t = typeof props.t === 'function' ? props.t : function (k) { return k; };

      const [status, setStatus] = useState(null);
      const [loadError, setLoadError] = useState(null);
      const [pollTick, setPollTick] = useState(0);
      const [notice, setNotice] = useState(null);
      const [copiedKey, setCopiedKey] = useState('');
      const [editingCreds, setEditingCreds] = useState(false);
      const [credBusy, setCredBusy] = useState(false);
      const [credError, setCredError] = useState(null);
      const [authBusy, setAuthBusy] = useState(false);
      const [authError, setAuthError] = useState(null);
      const [authUrl, setAuthUrl] = useState('');
      const [popupBlocked, setPopupBlocked] = useState(false);
      const [cancelBusy, setCancelBusy] = useState(false);
      const [cancelError, setCancelError] = useState(null);
      const [probeBusy, setProbeBusy] = useState(false);
      const [probeError, setProbeError] = useState(null);
      const [disconnectBusy, setDisconnectBusy] = useState(false);
      const [disconnectError, setDisconnectError] = useState(null);
      const [confirming, setConfirming] = useState(false);

      const mounted = useRef(true);
      const seq = useRef(0);
      const authBusyRef = useRef(false);
      const noticeTimer = useRef(null);
      const copyTimers = useRef({});

      /* ---------- effects ---------- */
      useEffect(function () {
        mounted.current = true;
        return function () { mounted.current = false; };
      }, []);

      const loadStatus = useCallback(async function () {
        const my = ++seq.current;
        try {
          const data = await requestJson('/status');
          if (!mounted.current || my !== seq.current) return;
          const payload = (data && data.status && typeof data.status === 'object' && !data.oauth && !data.connection) ? data.status : data;
          if (!payload || typeof payload !== 'object' || !payload.oauth || typeof payload.oauth !== 'object' || !payload.connection || typeof payload.connection !== 'object' || !payload.flow || typeof payload.flow !== 'object' || !payload.tools || typeof payload.tools !== 'object') {
            throw new Error('');
          }
          setStatus(payload);
          setLoadError(null);
        } catch (e) {
          if (!mounted.current || my !== seq.current) return;
          setLoadError(errMessage(e));
        } finally {
          if (mounted.current && my === seq.current) {
            setPollTick(function (n) { return n + 1; });
          }
        }
      }, []);

      useEffect(function () {
        loadStatus();
        function onVisibility() {
          if (document.visibilityState === 'visible') loadStatus();
        }
        document.addEventListener('visibilitychange', onVisibility);
        return function () { document.removeEventListener('visibilitychange', onVisibility); };
      }, [loadStatus]);

      useEffect(function () {
        return function () {
          if (noticeTimer.current) {
            clearTimeout(noticeTimer.current);
            noticeTimer.current = null;
          }
          const timers = copyTimers.current;
          Object.keys(timers).forEach(function (k) { clearTimeout(timers[k]); });
          copyTimers.current = {};
        };
      }, []);

      /* ---------- derived state ---------- */
      const oauth = (status && status.oauth) || {};
      const flow = (status && status.flow) || {};
      const connection = (status && status.connection) || {};
      const tools = (status && status.tools) || {};
      const flowState = flow.state || 'idle';
      const connState = connection.state || 'unknown';
      const toolsState = tools.state || 'idle';
      const flowBusy = flowState === 'waiting' || flowState === 'exchanging' || flowState === 'connecting' || flowState === 'probing';
      const connected = connection.installed === true && connState === 'connected';
      const establishing = connState === 'connecting' || (flowState === 'connected' && !connected);
      const isBusy = flowBusy || establishing;
      const configured = !!oauth.configured || flowState === 'connected';
      const fastPolling = flowBusy || connState === 'connecting' || toolsState === 'loading';

      useEffect(function () {
        const delay = fastPolling ? 1500 : 5000;
        const id = setTimeout(function () { loadStatus(); }, delay);
        return function () { clearTimeout(id); };
      }, [fastPolling, pollTick, loadStatus]);

      /* ---------- toast ---------- */
      const notify = useCallback(function (kind) {
        if (noticeTimer.current) clearTimeout(noticeTimer.current);
        setNotice(kind);
        noticeTimer.current = setTimeout(function () {
          if (mounted.current) setNotice(null);
        }, 2600);
      }, []);

      /* ---------- copy ---------- */
      const copyValue = useCallback(function (key, value) {
        if (!value) return;
        const text = String(value);
        function done(ok) {
          if (!mounted.current) return;
          if (!ok) { notify('copyfail'); return; }
          setCopiedKey(key);
          if (copyTimers.current[key]) clearTimeout(copyTimers.current[key]);
          copyTimers.current[key] = setTimeout(function () {
            if (mounted.current) {
              setCopiedKey(function (cur) { return cur === key ? '' : cur; });
            }
          }, 1800);
        }
        try {
          if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(fallbackCopy(text)); });
          } else {
            done(fallbackCopy(text));
          }
        } catch (e) {
          done(fallbackCopy(text));
        }
      }, [notify]);

      /* ---------- actions ---------- */
      const retryLoad = useCallback(function () {
        setLoadError(null);
        loadStatus();
      }, [loadStatus]);

      const saveCredentials = useCallback(async function (clientId, secret) {
        setCredError(null);
        setCredBusy(true);
        try {
          await requestJson('/credentials', { clientId: clientId, clientSecret: secret });
          if (mounted.current) {
            setEditingCreds(false);
            notify('saved');
          }
        } catch (e) {
          if (mounted.current) setCredError({ message: errMessage(e) });
        } finally {
          if (mounted.current) setCredBusy(false);
        }
        loadStatus();
      }, [loadStatus, notify]);

      const handleCredChange = useCallback(function () {
        setCredError(function (cur) { return cur ? null : cur; });
      }, []);

      const handleCredInvalid = useCallback(function () {
        setCredError({ message: '', key: 'formMissing' });
      }, []);

      const beginEdit = useCallback(function () {
        setCredError(null);
        setEditingCreds(true);
      }, []);

      const cancelEdit = useCallback(function () {
        setCredError(null);
        setEditingCreds(false);
      }, []);

      const startAuthorize = useCallback(async function () {
        if (authBusyRef.current) return;
        authBusyRef.current = true;
        setAuthError(null);
        setPopupBlocked(false);
        setAuthUrl('');
        setAuthBusy(true);
        setConfirming(false);
        setProbeError(null);
        setCancelError(null);

        /* Open the tab synchronously, inside the click gesture, so pop-up
           blockers allow it; navigate it only once the backend hands us the URL. */
        let win = null;
        try {
          win = window.open('', '_blank');
          if (win) {
            try { win.opener = null; } catch (e) { /* cross-origin about:blank: ignore */ }
          }
        } catch (e) { win = null; }

        let url = '';
        try {
          const data = await requestJson('/authorize', {});
          url = data && typeof data.authorizeUrl === 'string' ? data.authorizeUrl : '';
          if (!url) {
            try { if (win && !win.closed) win.close(); } catch (e) { /* ignore */ }
            if (mounted.current) setAuthError({ message: '', key: 'authMissingUrl' });
          } else {
            if (mounted.current) setAuthUrl(url);
            let navigated = false;
            if (win && !win.closed) {
              try {
                win.location.href = url;
                navigated = true;
              } catch (e) { navigated = false; }
            }
            if (navigated) {
              try { win.focus(); } catch (e) { /* ignore */ }
            } else if (mounted.current) {
              setPopupBlocked(true);
            }
          }
        } catch (e) {
          try { if (win && !win.closed) win.close(); } catch (e2) { /* ignore */ }
          if (mounted.current) setAuthError({ message: errMessage(e) });
        } finally {
          authBusyRef.current = false;
          if (mounted.current) setAuthBusy(false);
        }
        loadStatus();
      }, [loadStatus]);

      const cancelFlow = useCallback(async function () {
        setCancelError(null);
        setCancelBusy(true);
        try {
          await requestJson('/cancel', {});
          if (mounted.current) {
            setAuthUrl('');
            setPopupBlocked(false);
            setAuthError(null);
          }
        } catch (e) {
          if (mounted.current) setCancelError({ message: errMessage(e) });
        } finally {
          if (mounted.current) setCancelBusy(false);
        }
        loadStatus();
      }, [loadStatus]);

      const probe = useCallback(async function () {
        setProbeError(null);
        setProbeBusy(true);
        try {
          await requestJson('/probe', {});
        } catch (e) {
          if (mounted.current) setProbeError({ message: errMessage(e) });
        } finally {
          if (mounted.current) setProbeBusy(false);
        }
        loadStatus();
      }, [loadStatus]);

      const disconnect = useCallback(async function () {
        setDisconnectError(null);
        setDisconnectBusy(true);
        try {
          await requestJson('/disconnect', {});
          if (mounted.current) {
            setConfirming(false);
            notify('disconnected');
          }
        } catch (e) {
          if (mounted.current) setDisconnectError({ message: errMessage(e) });
        } finally {
          if (mounted.current) setDisconnectBusy(false);
        }
        loadStatus();
      }, [loadStatus, notify]);

      /* ---------- small builders ---------- */
      function head(glyph, tone, titleId, titleKey, descKey) {
        return h('div', { className: 'ghms-card__head' },
          h('div', { className: 'ghms-card__glyph' + (tone ? ' ghms-card__glyph--' + tone : '') }, glyph),
          h('div', { className: 'ghms-card__headtext' },
            h('h3', { className: 'ghms-card__title', id: titleId }, t(titleKey)),
            descKey ? h('p', { className: 'ghms-card__desc' }, t(descKey)) : null
          )
        );
      }

      function copyButton(key, value, labelKey, titleKey, withText) {
        const copied = copiedKey === key;
        return h('button', {
          type: 'button',
          className: 'ghms-copybtn' + (copied ? ' ghms-copybtn--ok' : ''),
          onClick: function () { copyValue(key, value); },
          'aria-label': copied ? t('copied') : t(labelKey),
          title: t(titleKey || labelKey)
        },
          h(Icon, { name: copied ? 'check' : 'copy', size: 15 }),
          (copied && withText !== false) ? h('span', { className: 'ghms-copybtn__text' }, t('copied')) : null
        );
      }

      function renderRecheckButton(secondary) {
        return h('button', {
          type: 'button',
          className: 'ghms-btn ' + (secondary ? 'ghms-btn--secondary' : 'ghms-btn--ghost ghms-btn--sm'),
          onClick: probe,
          disabled: probeBusy,
          'aria-busy': probeBusy ? 'true' : undefined
        },
          probeBusy ? h('span', { className: 'ghms-spin ghms-spin--sm', 'aria-hidden': 'true' }) : h(Icon, { name: 'refresh', size: 16 }),
          h('span', null, t(probeBusy ? 'rechecking' : 'recheck'))
        );
      }

      function renderAuthorizeButton(labelKey, large) {
        return h('button', {
          type: 'button',
          className: 'ghms-btn ghms-btn--primary' + (large === false ? '' : ' ghms-btn--lg'),
          onClick: startAuthorize,
          disabled: authBusy,
          'aria-busy': authBusy ? 'true' : undefined
        },
          authBusy ? h('span', { className: 'ghms-spin', 'aria-hidden': 'true' }) : h(Icon, { name: 'key', size: 17 }),
          h('span', null, t(authBusy ? 'authorizeOpening' : labelKey))
        );
      }

      function renderConfirm() {
        return h('div', { className: 'ghms-confirm' },
          h('div', { className: 'ghms-confirm__copy' },
            h('span', { className: 'ghms-confirm__title' }, t('confirmDisconnectTitle')),
            h('span', { className: 'ghms-confirm__body' }, t('confirmDisconnectBody'))
          ),
          h('div', { className: 'ghms-confirm__btns' },
            h('button', {
              type: 'button', className: 'ghms-btn ghms-btn--secondary',
              onClick: function () { setConfirming(false); setDisconnectError(null); },
              disabled: disconnectBusy
            }, t('cancel')),
            h('button', {
              type: 'button', className: 'ghms-btn ghms-btn--danger',
              onClick: disconnect,
              disabled: disconnectBusy,
              'aria-busy': disconnectBusy ? 'true' : undefined
            },
              disconnectBusy ? h('span', { className: 'ghms-spin ghms-spin--sm', 'aria-hidden': 'true' }) : null,
              h('span', null, t(disconnectBusy ? 'disconnecting' : 'disconnect'))
            )
          )
        );
      }

      function renderFallback() {
        if (!authUrl) return null;
        const copied = copiedKey === 'auth';
        return h('div', { className: 'ghms-fallback' },
          h('span', { className: 'ghms-fallback__icon' }, h(Icon, { name: 'info', size: 18 })),
          h('div', { className: 'ghms-fallback__body' },
            h('span', { className: 'ghms-fallback__title' }, t('popupBlockedTitle')),
            h('span', { className: 'ghms-fallback__text' }, t('popupBlockedBody')),
            h('div', { className: 'ghms-fallback__actions' },
              h('a', {
                className: 'ghms-btn ghms-btn--primary',
                href: authUrl, target: '_blank', rel: 'noopener noreferrer'
              }, h(Icon, { name: 'external', size: 16 }), h('span', null, t('openAuthPage'))),
              h('button', {
                type: 'button', className: 'ghms-btn ghms-btn--secondary',
                onClick: function () { copyValue('auth', authUrl); },
                'aria-label': t(copied ? 'copied' : 'copyLinkAria')
              },
                h(Icon, { name: copied ? 'check' : 'copy', size: 16 }),
                h('span', null, t(copied ? 'copied' : 'copyLink'))
              )
            )
          )
        );
      }

      function toolData() {
        const rawNames = Array.isArray(tools.names) ? tools.names : [];
        const names = rawNames.filter(function (n) { return typeof n === 'string' && n.length > 0; });
        const shown = names.slice(0, 6);
        const total = typeof tools.count === 'number' && isFinite(tools.count) ? tools.count : names.length;
        const more = Math.max(total - shown.length, 0);
        return { shown: shown, total: total, more: more };
      }

      function renderToolChips(left) {
        const d = toolData();
        if (!d.shown.length) return null;
        return h('div', { className: 'ghms-chipsblock' + (left ? ' ghms-chipsblock--left' : '') },
          h('ul', { className: 'ghms-chips' + (left ? ' ghms-chips--left' : ''), 'aria-label': t('toolsChipsLabel') },
            d.shown.map(function (name) {
              return h('li', { key: name, className: 'ghms-chip', title: name },
                h('span', { className: 'ghms-chip__text' }, name));
            }),
            d.more > 0 ? h('li', { key: '__more', className: 'ghms-chip ghms-chip--more' }, '+' + d.more + ' ' + t('moreToolsSuffix')) : null
          )
        );
      }

      /* ---------- 1. credentials ---------- */
      function renderSetupCard() {
        const redirectUri = oauth.redirectUri || '';
        return h('section', { className: 'ghms-card', 'aria-labelledby': 'ghms-title-setup', key: 'setup' },
          head(h(Icon, { name: 'key', size: 22 }), '', 'ghms-title-setup', 'setupTitle', 'setupLead'),
          h('ol', { className: 'ghms-guide' },
            h('li', { className: 'ghms-guide__item' },
              h('span', { className: 'ghms-guide__num', 'aria-hidden': 'true' }, '1'),
              h('h4', { className: 'ghms-guide__title' }, t('inst1Title')),
              h('p', { className: 'ghms-guide__body' }, t('inst1Body')),
              h('div', { className: 'ghms-inline-action' },
                h('a', { className: 'ghms-link', href: OAUTH_NEW_URL, target: '_blank', rel: 'noopener noreferrer' },
                  h('span', null, t('openGithubNew')),
                  h(Icon, { name: 'external', size: 14, className: 'ghms-link__icon' })
                )
              )
            ),
            h('li', { className: 'ghms-guide__item' },
              h('span', { className: 'ghms-guide__num', 'aria-hidden': 'true' }, '2'),
              h('h4', { className: 'ghms-guide__title' }, t('inst2Title')),
              h('div', { className: 'ghms-fieldblock' },
                h('span', { className: 'ghms-fieldlabel' }, t('homepageLabel')),
                h('span', { className: 'ghms-example' }, t('homepageHint'), ' ', h('code', { className: 'ghms-inlinecode' }, HOMEPAGE_EXAMPLE))
              ),
              h('div', { className: 'ghms-copyfield' },
                h('label', { className: 'ghms-fieldlabel', htmlFor: 'ghms-callback-uri' }, t('callbackLabel')),
                h('div', { className: 'ghms-code ghms-code--block' },
                  h('code', { className: 'ghms-code__text', id: 'ghms-callback-uri' }, redirectUri),
                  redirectUri ? copyButton('callback', redirectUri, 'copyCallbackAria', 'copyCallbackAria', true) : null
                ),
                h('p', { className: 'ghms-fieldhint' }, t('callbackHint')),
                h('p', { className: 'ghms-fieldhint' }, t('callbackFixedHint'))
              )
            ),
            h('li', { className: 'ghms-guide__item' },
              h('span', { className: 'ghms-guide__num', 'aria-hidden': 'true' }, '3'),
              h('h4', { className: 'ghms-guide__title' }, t('inst3Title')),
              h('p', { className: 'ghms-guide__body' }, t('inst3Body'))
            )
          ),
          h(CredentialForm, {
            key: 'setup', t: t, idPrefix: 'setup',
            initialClientId: '', secretSaved: false,
            busy: credBusy, error: credError,
            onSubmit: saveCredentials, onChange: handleCredChange, onInvalid: handleCredInvalid,
            submitLabelKey: 'saveContinue'
          })
        );
      }

      function renderEditCard() {
        return h('section', { className: 'ghms-card', 'aria-labelledby': 'ghms-title-edit', key: 'edit' },
          head(h(Icon, { name: 'edit', size: 22 }), '', 'ghms-title-edit', 'editTitle', 'editLead'),
          h(CredentialForm, {
            key: 'edit', t: t, idPrefix: 'edit',
            initialClientId: oauth.clientId || '', secretSaved: true,
            busy: credBusy, error: credError,
            onSubmit: saveCredentials, onChange: handleCredChange, onInvalid: handleCredInvalid,
            onCancel: cancelEdit, submitLabelKey: 'saveChanges'
          })
        );
      }

      function renderCredStrip() {
        return h('section', { className: 'ghms-card ghms-credpanel', 'aria-label': t('credLabel'), key: 'cred' },
          h('div', { className: 'ghms-cred' },
            h('span', { className: 'ghms-cred__badge' }, h(Icon, { name: 'check', size: 20, strokeWidth: 2.2 })),
            h('div', { className: 'ghms-cred__main' },
              h('div', { className: 'ghms-cred__label' },
                h('span', null, t('credLabel')),
                h('span', { className: 'ghms-tag' }, t('credSavedTag'))
              ),
              h('code', { className: 'ghms-cred__value', title: oauth.clientId || '' }, maskClientId(oauth.clientId)),
              h('span', { className: 'ghms-cred__hint' }, t('credSecretState'))
            ),
            h('button', { type: 'button', className: 'ghms-btn ghms-btn--secondary ghms-btn--sm', onClick: beginEdit },
              h(Icon, { name: 'edit', size: 15 }),
              h('span', null, t('edit'))
            )
          )
        );
      }

      /* ---------- 2. authorization ---------- */
      function renderAuthorizeCard() {
        const points = ['assurance1', 'assurance2', 'assurance3'];
        return h('section', { className: 'ghms-card', 'aria-labelledby': 'ghms-title-auth', key: 'auth' },
          head(h(Icon, { name: 'key', size: 22 }), '', 'ghms-title-auth', 'authTitle', 'authLead'),
          h('ul', { className: 'ghms-points' },
            points.map(function (k) {
              return h('li', { className: 'ghms-point', key: k },
                h('span', { className: 'ghms-point__check', 'aria-hidden': 'true' }, h(Icon, { name: 'check', size: 12, strokeWidth: 2.6 })),
                h('span', null, t(k)));
            })
          ),
          connState === 'unknown' ? h('div', { className: 'ghms-stack ghms-stack--top' }, h(InfoAlert, { text: t('unknownBody') })) : null,
          flowState === 'cancelled' ? h('div', { className: 'ghms-stack ghms-stack--top' }, h(InfoAlert, { text: t('cancelledNote') })) : null,
          popupBlocked && authUrl ? renderFallback() : null,
          authError ? h('div', { className: 'ghms-stack ghms-stack--top' },
            h(ErrorAlert, { t: t, titleKey: 'authorizeFailedTitle', message: authError.message, fallbackKey: authError.key || 'authMissingUrl' })) : null,
          h('div', { className: 'ghms-actions' }, renderAuthorizeButton('authorizeCta')),
          h('p', { className: 'ghms-foothint' }, h(Icon, { name: 'external', size: 13 }), h('span', null, t('authHintNewTab')))
        );
      }

      function renderProgressCard() {
        let phase = 'waiting';
        if (flowState === 'exchanging') phase = 'exchanging';
        else if (flowState === 'connecting') phase = 'connecting';
        else if (flowState === 'probing') phase = 'probing';
        else if (flowState === 'waiting') phase = 'waiting';
        else phase = 'establishing';

        let titleKey = 'waitingTitle';
        let bodyKey = 'waitingBody';
        let active = 0;
        if (phase === 'exchanging') { titleKey = 'flowExchangeTitle'; bodyKey = 'flowExchangeBody'; active = 1; }
        else if (phase === 'connecting') { titleKey = 'flowConnectTitle'; bodyKey = 'flowConnectBody'; active = 2; }
        else if (phase === 'probing') { titleKey = 'flowProbeTitle'; bodyKey = 'flowProbeBody'; active = 3; }
        else if (phase === 'establishing') { titleKey = 'flowEstablishTitle'; bodyKey = 'flowEstablishBody'; active = 2; }
        if (phase === 'connecting' && status && status.flow && status.flow.retrying === true) {
          titleKey = 'flowRetryTitle';
          bodyKey = 'flowRetryBody';
        }

        const waiting = phase === 'waiting';
        const showLinks = waiting && !!authUrl && !popupBlocked;
        const copied = copiedKey === 'auth';

        return h('section', { className: 'ghms-card', 'aria-labelledby': 'ghms-title-progress', 'aria-busy': 'true', key: 'progress' },
          h('div', { className: 'ghms-card__head' },
            h('div', { className: 'ghms-card__glyph' },
              waiting ? h(Icon, { name: 'key', size: 22 }) : h('span', { className: 'ghms-spin ghms-spin--lg', 'aria-hidden': 'true' })),
            h('div', { className: 'ghms-card__headtext' },
              h('h3', { className: 'ghms-card__title', id: 'ghms-title-progress' }, t(titleKey)),
              h('p', { className: 'ghms-card__desc' }, t(bodyKey))
            )
          ),
          h(Rail, { t: t, active: active }),
          waiting && popupBlocked && authUrl ? renderFallback() : null,
          cancelError ? h('div', { className: 'ghms-stack ghms-stack--top' },
            h(ErrorAlert, { t: t, titleKey: 'probeFailedTitle', message: cancelError.message, fallbackKey: 'genericError' })) : null,
          (waiting || showLinks) ? h('div', { className: 'ghms-actions ghms-actions--split' },
            waiting ? h('button', {
              type: 'button', className: 'ghms-btn ghms-btn--quiet', onClick: cancelFlow,
              disabled: cancelBusy, 'aria-busy': cancelBusy ? 'true' : undefined
            },
              cancelBusy ? h('span', { className: 'ghms-spin ghms-spin--sm', 'aria-hidden': 'true' }) : null,
              h('span', null, t(cancelBusy ? 'cancelling' : 'cancelAuth'))
            ) : h('span'),
            showLinks ? h('div', { className: 'ghms-actions__group' },
              h('a', { className: 'ghms-btn ghms-btn--ghost ghms-btn--sm', href: authUrl, target: '_blank', rel: 'noopener noreferrer' },
                h(Icon, { name: 'external', size: 15 }), h('span', null, t('reopenAuth'))),
              h('button', {
                type: 'button', className: 'ghms-btn ghms-btn--ghost ghms-btn--sm',
                onClick: function () { copyValue('auth', authUrl); },
                'aria-label': t(copied ? 'copied' : 'copyLinkAria')
              },
                h(Icon, { name: copied ? 'check' : 'copy', size: 15 }),
                h('span', null, t(copied ? 'copied' : 'copyLink'))
              )
            ) : null
          ) : null,
          h('p', { className: 'ghms-foothint' }, h(Icon, { name: 'clock', size: 13 }), h('span', null, t('progressAutoHint')))
        );
      }

      function renderProblemCard() {
        const flowFailed = flowState === 'error';
        const connFailed = connState === 'failed';
        const installed = connection.installed === true;
        const titleKey = (!flowFailed && connFailed) ? 'connFailedTitle' : 'flowErrorTitle';
        const descKey = connFailed ? 'connFailedBody' : null;
        return h('section', { className: 'ghms-card', 'aria-labelledby': 'ghms-title-problem', key: 'problem' },
          head(h(Icon, { name: 'alert', size: 22 }), 'danger', 'ghms-title-problem', titleKey, descKey),
          h('div', { className: 'ghms-stack' },
            flowFailed ? h(ErrorAlert, { t: t, message: flow.error, fallbackKey: 'flowErrorFallback' }) : null,
            connFailed ? h(ErrorAlert, { t: t, message: connection.error, fallbackKey: 'connErrorFallback' }) : null
          ),
          probeError ? h('div', { className: 'ghms-stack ghms-stack--top' },
            h(ErrorAlert, { t: t, titleKey: 'probeFailedTitle', message: probeError.message, fallbackKey: 'genericError' })) : null,
          disconnectError ? h('div', { className: 'ghms-stack ghms-stack--top' },
            h(ErrorAlert, { t: t, titleKey: 'disconnectFailedTitle', message: disconnectError.message, fallbackKey: 'genericError' })) : null,
          confirming ? renderConfirm() : h('div', { className: 'ghms-actions' },
            renderAuthorizeButton(flowFailed ? 'retryAuth' : 'reauthorize'),
            renderRecheckButton(true),
            installed ? h('button', {
              type: 'button', className: 'ghms-btn ghms-btn--destructive',
              onClick: function () { setDisconnectError(null); setConfirming(true); }
            }, h(Icon, { name: 'power', size: 16 }), h('span', null, t('disconnect'))) : null
          )
        );
      }

      function renderOffCard() {
        return h('section', { className: 'ghms-card', 'aria-labelledby': 'ghms-title-off', key: 'off' },
          head(h(Icon, { name: 'info', size: 22 }), 'warn', 'ghms-title-off', 'offTitle', 'offBody'),
          flowState === 'error' ? h('div', { className: 'ghms-stack ghms-stack--top' },
            h(ErrorAlert, { t: t, titleKey: 'flowErrorTitle', message: flow.error, fallbackKey: 'flowErrorFallback' })) : null,
          authError ? h('div', { className: 'ghms-stack ghms-stack--top' },
            h(ErrorAlert, { t: t, titleKey: 'authorizeFailedTitle', message: authError.message, fallbackKey: authError.key || 'authMissingUrl' })) : null,
          popupBlocked && authUrl ? renderFallback() : null,
          h('div', { className: 'ghms-actions' },
            renderAuthorizeButton('enableReauth'),
            probeError ? null : null
          )
        );
      }

      /* ---------- 3. connected ---------- */
      function renderConnectedCard() {
        const d = toolData();
        const serverName = connection.serverName || status.serverName || 'github-mcp';
        const mcpUrl = status.mcpUrl || '';
        const toolsReady = toolsState === 'ready';
        const toolsLoading = toolsState === 'loading';

        let toolsValue;
        if (toolsReady) {
          toolsValue = h('span', { className: 'ghms-metric__num' }, String(d.total));
        } else if (toolsLoading || toolsState === 'idle') {
          toolsValue = h(React.Fragment, null,
            h('span', { className: 'ghms-metric__skeleton ghms-skel', 'aria-hidden': 'true' }),
            h('span', { className: 'ghms-spin ghms-spin--sm', 'aria-hidden': 'true' }));
        } else {
          toolsValue = h('span', { className: 'ghms-metric__num ghms-metric__num--muted', 'aria-hidden': 'true' }, '\u2014');
        }
        const toolsHintKey = toolsReady ? 'metricToolsHintReady' : toolsLoading ? 'metricToolsHintLoading' : toolsState === 'idle' ? 'metricToolsHintIdle' : 'metricToolsHintError';

        return h('section', { className: 'ghms-card ghms-success', 'aria-labelledby': 'ghms-title-connected', key: 'connected' },
          h('div', { className: 'ghms-success__inner' },
            h('div', { className: 'ghms-halo' },
              h('svg', { viewBox: '0 0 56 56', width: 52, height: 52, 'aria-hidden': 'true', focusable: 'false' },
                h('circle', { cx: 28, cy: 28, r: 26, fill: 'currentColor' }),
                h('path', { d: 'M16.6 29.2l7.6 7.6L40 21', fill: 'none', stroke: 'var(--dsw-alias-label-primary-foreground)', strokeWidth: 4.4, strokeLinecap: 'round', strokeLinejoin: 'round' })
              )
            ),
            h('h3', { className: 'ghms-success__title', id: 'ghms-title-connected' }, t('connectedTitle')),
            h('p', { className: 'ghms-success__desc' }, t('connectedBody')),
            h('div', { className: 'ghms-metrics' },
              h('div', { className: 'ghms-metric' },
                h('span', { className: 'ghms-metric__label' }, t('metricToolsLabel')),
                h('span', { className: 'ghms-metric__value' }, toolsValue),
                h('span', { className: 'ghms-metric__hint' }, t(toolsHintKey))
              ),
              h('div', { className: 'ghms-metric' },
                h('span', { className: 'ghms-metric__label' }, t('metricServerLabel')),
                h('span', { className: 'ghms-metric__name' }, h(Icon, { name: 'branch', size: 16 }), h('span', null, serverName)),
                h('span', { className: 'ghms-metric__hint' }, t('metricServerHint'))
              )
            ),
            toolsReady ? renderToolChips(false) : null,
            toolsState === 'error' ? h('div', { className: 'ghms-stack ghms-stack--top' },
              h(ErrorAlert, { t: t, titleKey: 'toolsErrorTitle', message: tools.message, fallbackKey: 'toolsErrorFallback' })) : null,
            h('div', { className: 'ghms-endpoint' },
              h('span', { className: 'ghms-endpoint__ident' }, h(Icon, { name: 'branch', size: 15 }), h('span', null, serverName)),
              h('span', { className: 'ghms-endpoint__url' }, mcpUrl),
              mcpUrl ? copyButton('endpoint', mcpUrl, 'copyEndpointAria', 'copyEndpointAria', false) : null
            ),
            probeError ? h('div', { className: 'ghms-stack' },
              h(ErrorAlert, { t: t, titleKey: 'probeFailedTitle', message: probeError.message, fallbackKey: 'genericError' })) : null,
            disconnectError ? h('div', { className: 'ghms-stack' },
              h(ErrorAlert, { t: t, titleKey: 'disconnectFailedTitle', message: disconnectError.message, fallbackKey: 'genericError' })) : null,
            confirming ? renderConfirm() : h('div', { className: 'ghms-actions ghms-actions--split' },
              h('button', {
                type: 'button', className: 'ghms-btn ghms-btn--destructive',
                onClick: function () { setDisconnectError(null); setConfirming(true); }
              }, h(Icon, { name: 'power', size: 16 }), h('span', null, t('disconnect'))),
              renderRecheckButton(true)
            )
          )
        );
      }

      function renderToolsStrip() {
        const d = toolData();
        let value;
        if (toolsState === 'ready') {
          value = h('span', { className: 'ghms-toolstrip__count' }, String(d.total), h('span', { className: 'ghms-toolstrip__unit' }, t('toolsCountSuffix')));
        } else if (toolsState === 'error') {
          value = h('span', { className: 'ghms-toolstrip__state' }, h(Icon, { name: 'alert', size: 15 }), h('span', null, t('metricToolsHintError')));
        } else {
          value = h('span', { className: 'ghms-toolstrip__state' }, h('span', { className: 'ghms-spin ghms-spin--sm', 'aria-hidden': 'true' }), h('span', null, t('metricToolsHintLoading')));
        }
        return h('section', { className: 'ghms-card ghms-toolscard', 'aria-label': t('toolsStripTitle'), key: 'tools' },
          h('div', { className: 'ghms-toolstrip__row' },
            h('span', { className: 'ghms-toolstrip__label' }, h(Icon, { name: 'branch', size: 16 }), h('span', null, t('toolsStripTitle'))),
            value
          ),
          toolsState === 'error' ? h('div', { className: 'ghms-stack ghms-stack--top' },
            h(ErrorAlert, { t: t, message: tools.message, fallbackKey: 'toolsErrorFallback' })) : null,
          toolsState === 'ready' ? renderToolChips(true) : null
        );
      }

      /* ---------- shell pieces ---------- */
      function renderSkeleton() {
        return h('div', { className: 'ghms-card ghms-skelcard', 'aria-busy': 'true', key: 'skeleton' },
          h('div', { className: 'ghms-skel', style: { width: '42%', height: '20px' } }),
          h('div', { className: 'ghms-skel', style: { width: '86%', height: '13px', marginTop: '14px' } }),
          h('div', { className: 'ghms-skel', style: { width: '64%', height: '13px', marginTop: '8px' } }),
          h('div', { className: 'ghms-skelsplit', style: { marginTop: '24px' } },
            h('div', { className: 'ghms-skel', style: { height: '44px', flex: '1 1 160px', borderRadius: '12px' } }),
            h('div', { className: 'ghms-skel', style: { height: '44px', flex: '1 1 160px', borderRadius: '12px' } })),
          h('p', { className: 'ghms-skel__text' },
            h('span', { className: 'ghms-spin', 'aria-hidden': 'true' }),
            h('span', null, t('loadingStatus')))
        );
      }

      function renderFatal() {
        return h('div', { className: 'ghms-card ghms-fatal', role: 'alert', key: 'fatal' },
          h('div', { className: 'ghms-alert ghms-alert--danger' },
            h('span', { className: 'ghms-alert__icon' }, h(Icon, { name: 'alert', size: 18 })),
            h('div', { className: 'ghms-alert__body' },
              h('span', { className: 'ghms-alert__title' }, t('backendDownTitle')),
              h('span', { className: 'ghms-alert__msg' }, (loadError && String(loadError).trim()) ? String(loadError) : t('backendDownHint')))),
          h('div', { className: 'ghms-actions' },
            h('button', { type: 'button', className: 'ghms-btn ghms-btn--primary', onClick: retryLoad },
              h(Icon, { name: 'refresh', size: 16 }), h('span', null, t('retry'))))
        );
      }

      /* ---------- body routing ---------- */
      let sections = [];
      if (!status) {
        sections = [loadError !== null ? renderFatal() : renderSkeleton()];
      } else if (editingCreds) {
        sections.push(renderEditCard());
        if (connected) sections.push(renderConnectedCard());
      } else if (!configured) {
        sections.push(renderSetupCard());
      } else {
        let contextual;
        if (connected) contextual = renderConnectedCard();
        else if (isBusy) contextual = renderProgressCard();
        else if (connState === 'off') contextual = renderOffCard();
        else if (flowState === 'error' || connState === 'failed') contextual = renderProblemCard();
        else contextual = renderAuthorizeCard();

        if (connected) {
          sections.push(contextual);
          sections.push(renderCredStrip());
          if (toolsState !== 'idle' && toolsState !== 'ready' && toolsState !== 'loading') sections.push(renderToolsStrip());
        } else {
          sections.push(renderCredStrip());
          sections.push(contextual);
          if (toolsState !== 'idle') sections.push(renderToolsStrip());
        }
      }

      /* ---------- stepper / pill / live text ---------- */
      let currentStep = 1;
      if (configured) {
        const laterStage = flowState === 'exchanging' || flowState === 'connecting' || flowState === 'probing' || connected || establishing || connState === 'connecting' || connState === 'off' || connState === 'failed';
        currentStep = laterStage ? 3 : 2;
      }

      let pill = { tone: 'neutral', key: 'pillNotConnected' };
      if (connected) {
        if (toolsState === 'ready') pill = { tone: 'success', key: 'pillConnected' };
        else if (toolsState === 'loading' || toolsState === 'idle') pill = { tone: 'progress', key: 'pillVerifying' };
        else pill = { tone: 'success', key: 'pillConnected' };
      } else if (isBusy) {
        pill = { tone: 'progress', key: 'pillInProgress' };
      } else if (flowState === 'error' || connState === 'failed') {
        pill = { tone: 'danger', key: 'pillAttention' };
      } else if (connState === 'off') {
        pill = { tone: 'neutral', key: 'pillDisabled' };
      }

      let liveText = '';
      if (loadError !== null) liveText = t('liveBackendDown');
      else if (status) {
        if (connected) liveText = toolsState === 'ready' ? t('liveConnectedTools') : toolsState === 'loading' ? t('liveVerifyingTools') : t('liveConnected');
        else if (isBusy) {
          if (flowState === 'waiting') liveText = t('liveWaiting');
          else if (flowState === 'exchanging') liveText = t('flowExchangeTitle');
          else if (flowState === 'connecting' || connState === 'connecting') liveText = t(status.flow && status.flow.retrying === true ? 'flowRetryTitle' : 'flowConnectTitle');
          else if (flowState === 'probing') liveText = t('flowProbeTitle');
          else liveText = t('flowEstablishTitle');
        } else if (flowState === 'error') liveText = t('liveFlowError');
        else if (connState === 'failed') liveText = t('liveConnFailed');
        else if (connState === 'off') liveText = t('liveOff');
        else if (!configured) liveText = t('liveNeedSetup');
        else liveText = t('liveReadyToAuthorize');
      }

      /* ---------- compose ---------- */
      const children = [];

      children.push(h('div', { className: 'ghms-hero', key: 'hero' },
        h('div', { className: 'ghms-hero__main' },
          h('div', { className: 'ghms-tile', 'aria-hidden': 'true' }, h(AppMark, { size: 38 })),
          h('div', { className: 'ghms-hero__text' },
            h('span', { className: 'ghms-eyebrow' }, t('eyebrow')),
            h('h2', { className: 'ghms-title', id: 'ghms-hero-title' }, t('title')),
            h('p', { className: 'ghms-subtitle' }, t('subtitle'))
          )
        ),
        h('div', { className: 'ghms-hero__pill' },
          h('span', { className: 'ghms-pill ghms-pill--' + pill.tone },
            pill.tone === 'success'
              ? h(Icon, { name: 'check', size: 13, strokeWidth: 2.4 })
              : h('span', { className: 'ghms-pill__dot', 'aria-hidden': 'true' }),
            h('span', null, t(pill.key))
          )
        )
      ));

      if (status && loadError !== null) {
        children.push(h('div', { className: 'ghms-banner', role: 'status', key: 'banner' },
          h('span', { className: 'ghms-banner__icon', 'aria-hidden': 'true' }, h(Icon, { name: 'alert', size: 17 })),
          h('span', { className: 'ghms-banner__text' },
            h('span', { className: 'ghms-banner__title' }, t('backendDownTitle')),
            h('span', { className: 'ghms-banner__hint' }, t('backendDownHint'))
          ),
          h('button', { type: 'button', className: 'ghms-btn ghms-btn--secondary ghms-btn--sm', onClick: retryLoad },
            h(Icon, { name: 'refresh', size: 14 }), h('span', null, t('retry')))
        ));
      }

      if (notice) {
        const danger = notice === 'copyfail';
        children.push(h('div', { className: 'ghms-toastrow', key: 'toast' },
          h('div', { className: 'ghms-toast' + (danger ? ' ghms-toast--danger' : ''), role: 'status' },
            h(Icon, { name: danger ? 'alert' : 'check', size: 14, strokeWidth: 2.4 }),
            h('span', null, t(danger ? 'copyFailed' : notice === 'saved' ? 'savedOk' : 'disconnectedOk'))
          )
        ));
      }

      if (status) {
        children.push(h('ol', { className: 'ghms-steps', 'aria-label': t('stepsLabel'), key: 'steps' },
          ['stepOauth', 'stepAuthorize', 'stepComplete'].map(function (k, i) {
            const n = i + 1;
            const state = n < currentStep ? 'done' : (n === currentStep ? 'current' : 'upcoming');
            return h('li', {
              key: k,
              className: 'ghms-step ghms-step--' + state,
              'aria-current': state === 'current' ? 'step' : undefined
            },
              h('span', { className: 'ghms-step__dot', 'aria-hidden': 'true' },
                state === 'done' ? h(Icon, { name: 'check', size: 12, strokeWidth: 2.6 }) : String(n)),
              h('span', { className: 'ghms-step__label' },
                t(k),
                h('span', { className: 'ghms-sr' }, ', ' + t(state === 'done' ? 'stepStateDone' : state === 'current' ? 'stepStateCurrent' : 'stepStateUpcoming'))
              )
            );
          })
        ));
      }

      for (let i = 0; i < sections.length; i++) children.push(sections[i]);

      children.push(h('div', { className: 'ghms-footer', key: 'footer' },
        h('p', { className: 'ghms-footer__privacy' },
          h(Icon, { name: 'shield', size: 15 }),
          h('span', null, t('footerPrivacy'))
        ),
        h('span', { className: 'ghms-footer__meta' },
          h('span', null, t('footerVersion'), ' ', h('span', { className: 'ghms-footer__ver' }, 'v' + ((status && status.version) || '1.0.0'))),
          status && status.mcpUrl ? h('span', { className: 'ghms-footer__dot', 'aria-hidden': 'true' }) : null,
          status && status.mcpUrl ? h('span', null, status.mcpUrl) : null
        )
      ));

      children.push(h('div', { className: 'ghms-sr', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true', key: 'live' }, liveText));

      return h.apply(null, ['section', {
          className: 'ghms-root',
          'aria-labelledby': 'ghms-hero-title',
          'data-ghms-view': (props.view || 'page')
        }].concat(children));
    }

    const NS = 'githubMcpSetup';

    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'github-mcp-setup: dictionaries');
      ctx.effect(() => {
        const style = document.createElement('style');
        style.setAttribute('data-ghms-style', 'true');
        style.textContent = CSS;
        document.head.appendChild(style);
        return () => { style.remove(); };
      }, 'github-mcp-setup: styles');
      ctx.effect(() => ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
        name: 'plugins.bundle.config', key: 'dsh-github-mcp-setup', locale: NS,
      }, SetupPanel)), 'github-mcp-setup: bundle config');
    }

    return { inject: ['slots', 'locale'], apply };
  },
});
