# E-REKON BMD — Automated encrypted database backup

This workflow creates a daily logical dump of the Supabase `public` schema at 00:00 WIB and stores only an AES-256-encrypted GitHub Actions artifact for up to 90 days. It can also be started manually with **Actions → E-REKON Encrypted Database Backup → Run workflow**. GitHub only activates scheduled workflows from the repository's default branch; the daily schedule therefore starts after this workflow is merged to the default branch. Until then, it can be run manually from this branch.

## One-time setup (no paid service)

In the GitHub repository, open **Settings → Secrets and variables → Actions → New repository secret** and add:

1. `SUPABASE_DB_URL`: the PostgreSQL **Session pooler** connection string from Supabase Database → Connect. Use the session pooler because GitHub-hosted runners may not have IPv6 connectivity to the direct database endpoint. Include SSL mode if the connection string requires it. Never put this value in source code or a commit.
2. `BACKUP_ENCRYPTION_PASSPHRASE`: a unique, strong passphrase of at least 24 characters. Keep it in a password manager and do not lose it; GitHub stores only the encrypted artifact.

After both secrets are saved, run the workflow manually once from the Actions tab. A successful run must produce an artifact named `erekon-encrypted-db-backup-...`.

## Scope and limitations

- The dump includes the PostgreSQL `public` schema, including E-REKON users, sessions, audit records, functions, and application-state data.
- The dump is encrypted before upload. The repository is public, so **never upload an unencrypted database dump**.
- GitHub artifact retention is 90 days. Download and retain critical copies elsewhere if a longer retention period is required.
- This is a logical database backup, not a complete Supabase project backup. It does not include Storage file contents (including PDFs), Edge Function deployment files/secrets, Auth/platform settings, or project configuration.
- Supabase Free does not provide managed automatic database backups. This workflow is an external, encrypted workaround; it does not change the Supabase plan.
- Do not restore over the live project as a test. Restore only to a separate disposable database after reviewing the dump.

## Restore outline

Download the encrypted artifact from the Actions run, decrypt it with the exact passphrase, inspect it with `pg_restore --list`, then restore to a separate PostgreSQL/Supabase project using `pg_restore`. A restore to the live project can overwrite data and must never be done without a separate verified recovery plan.
