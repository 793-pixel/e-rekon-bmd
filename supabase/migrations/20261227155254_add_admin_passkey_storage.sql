-- Reproducible source for the Admin-only WebAuthn Passkey storage.
-- This migration is already applied in the production project (version 20261227155254).
-- IF NOT EXISTS keeps this file safe for fresh installations and schema reconciliation.

create table if not exists public.erekon_admin_passkeys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.erekon_users(id) on delete cascade,
  credential_id text not null unique,
  public_key text not null,
  sign_count bigint not null default 0 check (sign_count >= 0),
  transports text[] not null default '{}',
  device_type text,
  backed_up boolean not null default false,
  aaguid text,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

create table if not exists public.erekon_passkey_challenges (
  id uuid primary key default gen_random_uuid(),
  challenge text not null unique,
  challenge_type text not null check (challenge_type in ('registration', 'authentication')),
  user_id uuid references public.erekon_users(id) on delete cascade,
  session_token_hash text,
  expected_origin text not null,
  expected_rp_id text not null,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint erekon_passkey_challenges_context_check check (
    (challenge_type = 'registration' and user_id is not null and session_token_hash is not null)
    or (challenge_type = 'authentication' and session_token_hash is null)
  )
);

create index if not exists erekon_admin_passkeys_user_id_idx
  on public.erekon_admin_passkeys(user_id);
create index if not exists erekon_passkey_challenges_expires_at_idx
  on public.erekon_passkey_challenges(expires_at);

alter table public.erekon_admin_passkeys enable row level security;
alter table public.erekon_passkey_challenges enable row level security;

-- These tables are accessed only by the authenticated server-side Edge Function
-- using the service role. Browser roles must never read or mutate credentials.
revoke all on table public.erekon_admin_passkeys from public, anon, authenticated;
revoke all on table public.erekon_passkey_challenges from public, anon, authenticated;
