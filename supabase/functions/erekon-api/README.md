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
- `bootstrapAdmin`: `{ action, bootstrapSecret, displayName, username, password }`

Passwords must be at least 12 characters. Hashes use PBKDF2-HMAC-SHA256 with at least 120,000 iterations, compatible with the legacy Apps Script password hash format. Session tokens are random opaque values; only SHA-256 token hashes are stored in PostgreSQL. Sessions have a 30-minute sliding idle timeout.

Login throttling is database-backed: five failed attempts within the 15-minute window trigger a 15-minute block. A partial unique index prevents creation of more than one administrator.

## Deployment sequence

1. Create a new Supabase project. Do not point this migration at the legacy Drive database.
2. Apply the SQL migration in `supabase/migrations`.
3. Set the Edge Function secrets listed above.
4. Deploy `erekon-api`.
5. Call `bootstrapAdmin` once over HTTPS, then remove the bootstrap secret.
6. Initialize the single application snapshot through the controlled migration/import step before enabling user access.
7. Integrate the frontend API adapter and test login, session expiry, admin/operator permissions, concurrent saves, backup/restore, and PDF output before cutover.

## Current limitations

- The Edge Function has been committed to the migration branch but has not been deployed or tested against a real Supabase project.
- The existing Apps Script frontend still calls `google.script.run`; it has not yet been switched to this API.
- Initial administrator and application-data migration require a controlled one-time process. Do not manually paste production passwords or the legacy database into source code.
- PDF Storage operations are the next backend increment; the private bucket is already defined by the SQL migration.
- Do not cut over or disable Apps Script until the full acceptance checklist passes.
