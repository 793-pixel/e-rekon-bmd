# Supabase Edge API — E-REKON BMD

This function is the server-side boundary for the Supabase migration. The service-role key is read only from Edge Function secrets and must never be copied into browser files.

## Required Edge Function secrets

Set these in the Supabase project before deployment:

- `SUPABASE_URL` — supplied automatically by Supabase in hosted Edge Functions.
- `SUPABASE_SERVICE_ROLE_KEY` — server-only service-role key.
- `APP_ORIGIN` — exact deployed frontend origin, for example `https://793-pixel.github.io` (no path and no trailing slash).
- `EREKON_BOOTSTRAP_SECRET` — a long, random, one-time secret used to create the first administrator. Remove/rotate it immediately after bootstrap.

The function is configured with `verify_jwt = false` because it uses its own opaque E-REKON session token. Every protected action validates the token against the server-side session table.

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
4. Deploy `erekon-api`.
5. Call `bootstrapAdmin` once over HTTPS, then remove the bootstrap secret.
6. The administrator logs in and uses **Siapkan database baru** in the frontend to create the blank application snapshot. Do not import `e-rekon-bmd-data.json` or sample data.
7. Integrate the frontend API adapter and test login, session expiry, admin/operator permissions, concurrent saves, backup/restore, and PDF output before cutover.

## Current status and limitations

- The Edge Function is deployed to the Supabase project and the administrator login plus `loadApplicationData` have been tested successfully. Recent branch-side operator permission and logout-audit changes have not yet been redeployed to the live function.
- The successful load test returned `data: null` and revision `0`; the application snapshot has deliberately not been initialized yet.
- The migration frontend uses `supabase-api.js` and this Edge Function; it does not use `google.script.run` at runtime.
- Operator snapshot changes are checked in the Edge Function against the previous server snapshot; the SQL save RPC additionally preserves protected fields and enforces revision checks.
- PDF Storage upload/download operations are not implemented yet; the private bucket is already defined by the SQL migration.
- Full browser, Excel, CRUD, multi-user, mobile, and PDF acceptance tests remain outstanding.
- Do not merge to `main`, cut over, or disable Apps Script until the full acceptance checklist passes and the administrator explicitly approves.
