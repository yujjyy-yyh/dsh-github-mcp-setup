# Changelog

## 1.0.2 — 2026-12-31

- Fixed GitHub MCP disconnecting with HTTP 401 when a previously authorized GitHub access token expires. Earlier releases discarded the refresh token and expiry fields returned by GitHub, so an expired token could not be renewed.
- The plugin now keeps the refresh token and expiry timestamps in the local DSH credential store, renews expiring tokens shortly before expiry, updates the Connector with the new access token, and retries temporary refresh failures with backoff. Tokens issued without a refresh token continue to work until they expire and can be reauthorized from the card.
- Changing OAuth App credentials or disconnecting clears the stored refresh state so it can never be used with another OAuth App.
- Added OAuth refresh exchange tests and an end-to-end Host lifecycle test covering first authorization, automatic refresh, token rotation and credential changes.

## 1.0.1 — 2026-12-31

- Fixed the install-time incompatibility with DSH `0.4.0-rc.2`: the manifest's `engines.dsh` now accepts verified `^0.3.0-rc.2` and `^0.4.0-rc.2` release lines. Without this, DSH silently skips the bundle's host and client rows, so the setup page's backend becomes unreachable and the GitHub MCP connector is never started.
- Verified the Host API lifecycle and the real setup page on DSH `0.4.0-rc.2`, including saved OAuth App credentials and a live GitHub MCP connection.

## 1.0.0

- Initial release: Apple-style setup page, per-user GitHub OAuth App flow, local credential storage, GitHub MCP connector provisioning, and tool verification.
