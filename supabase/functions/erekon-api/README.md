# Supabase Edge API — E-REKON BMD

This function is the server-side boundary for the Supabase migration. The service-role key is read only from Edge Function secrets and must never be copied into browser files.

## Required Edge Function secrets

Set these in the Supabase project before deployment:

- `SUPABASE_URL` — supplied automatically by Supabase in hosted Edge Functions.
- `SUPABASE_SERVICE_ROLE_KEY` — server-only service-role key.
- `APP_ORIGIN` — exact deployed frontend origin, for example `https://793-pixel.github.io` (no path and no trailing slash).
- `EREKON_BOOTSTRAP_SECRET` — a long, random, one-time secret used to create the first administrator. Remove/rotate it immediately after bootstrap.

The API function is configured with `verify_jwt = false` because it uses its own opaque E-REKON session token. Every protected action validates the token against the server-side session table. The preview function is also `verify_jwt = false` and serves the pinned frontend from the project's dedicated Supabase origin; browser API calls use the same-origin `/functions/v1/erekon-preview/__api` gateway. The shared `raw.githack.com` host is used only for server-to-server static asset retrieval, never as the browser's application origin.

## Actions currently implemented

All requests are JSON POST requests to the deployed `erekon-api` function.

- `login`: `{ action, username, password }`
- `keepAlive`: `{ action, token }`
- `logout`: `{ action, token }`
- `changeOwnPassword`: `{ action, token, oldPassword, newPassword }`
- `loadApplicationData`: `{ action, token }`
- `initializeApplicationData`: `{ action, token, data }` (administrator only; one-time, refuses to overwrite existing state)
- `adminGetAuditLog`: `{ action, token, limit }`
- `recordPrint`: `{ action, token, reportName }`
- `saveApplicationData`: `{ action, token, data, expectedRevision }`
- `adminListUsers`: `{ action, token }`
- `adminCreateOperator`: `{ action, token, displayName, username, temporaryPassword }`
- `adminResetOperatorPassword`: `{ action, token, userId, temporaryPassword }`
- `adminSetOperatorActive`: `{ action, token, userId, active }`
- `adminClearSimda`: `{ action, token, expectedRevision }` (administrator only; clears imported balances while preserving Master SKPD identity rows)
- `bootstrapAdmin`: `{ action, bootstrapSecret, displayName, username, password }`

Passwords must be at least 12 characters. Hashes use PBKDF2-HMAC-SHA256 with at least 120,000 iterations, compatible with the legacy Apps Script password hash format. Session tokens are random opaque values; only SHA-256 token hashes are stored in PostgreSQL. Sessions have a 30-minute sliding idle timeout.

Login throttling is database-backed: five failed attempts within the 15-minute window trigger a 15-minute block. A partial unique index prevents creation of more than one administrator.

## Deployment sequence

1. Create a new Supabase project. Do not point this migration at the legacy Drive database.
2. Apply the SQL migration in `supabase/migrations`.
3. Set the Edge Function secrets listed above.
4. Deploy `erekon-api` and `erekon-preview` with `verify_jwt = false`.
5. Call `bootstrapAdmin` once over HTTPS, then remove the bootstrap secret.
6. If the application snapshot has not been initialized, the administrator may use **Siapkan database baru** once. Never overwrite an existing application snapshot or import `e-rekon-bmd-data.json` or sample data.
7. Test login, tab-session restoration, session expiry, admin/operator permissions, concurrent saves, backup/restore, Excel imports, and PDF output before cutover.

## Current status and limitations

- The live `erekon-api` and `erekon-preview` functions are deployed. The preview now keeps the browser on the project's dedicated Supabase origin and proxies API requests through the same origin.
- The frontend stores its opaque session token in tab-scoped `sessionStorage`; refresh restoration is validated by the browser smoke test with a mocked test account. Actual account credentials are not used in automated tests.
- The application snapshot is already initialized in Supabase. Never run initialization against this existing project and never overwrite the live snapshot with sample data.
- The migration frontend uses `supabase-api.js` and the same-origin preview gateway; it does not use `google.script.run` at runtime.
- Operator snapshot changes are checked in the Edge Function against the previous server snapshot; the SQL save RPC additionally preserves protected fields and enforces revision checks.
- PDF Storage upload/download operations are not implemented yet; the private bucket is already defined by the SQL migration.
- Automated tests cover mutation classification, accounting calculations, Master SKPD and balance imports, operator cross-SKPD permissions, live preview assets, tab-session restoration, and BAR appendix composition. They do not replace acceptance with real administrator/operator credentials, actual imported workbooks, concurrent real-user saves, or the final PDF opened on the user's PC.
- Do not merge to `main`, cut over, or disable Apps Script until the remaining live acceptance checks pass and the administrator explicitly approves.
