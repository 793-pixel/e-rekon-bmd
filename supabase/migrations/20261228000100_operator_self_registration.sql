-- Operator self-registration: allow-listed names and pending requests.
create table public.erekon_operator_eligible_names (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(btrim(full_name)) between 1 and 100),
  normalized_name text not null unique check (normalized_name = lower(regexp_replace(btrim(full_name), '\s+', ' ', 'g'))),
  active boolean not null default true,
  claimed_by uuid unique references public.erekon_users(id) on delete set null,
  claimed_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid references public.erekon_users(id) on delete set null,
  check ((claimed_by is null and claimed_at is null) or (claimed_by is not null and claimed_at is not null))
);

create table public.erekon_operator_registration_requests (
  id uuid primary key default gen_random_uuid(),
  eligible_name_id uuid not null references public.erekon_operator_eligible_names(id) on delete restrict,
  full_name text not null check (char_length(btrim(full_name)) between 1 and 100),
  username text not null check (username = lower(btrim(username)) and username ~ '^[a-z0-9._-]{4,40}$'),
  password_salt text not null,
  password_hash text not null,
  password_iterations integer not null check (password_iterations >= 600000),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reviewed_by uuid references public.erekon_users(id) on delete set null,
  reviewed_at timestamptz,
  rejection_reason text,
  created_at timestamptz not null default now(),
  check ((status = 'pending' and reviewed_at is null) or (status in ('approved','rejected') and reviewed_at is not null))
);

create unique index erekon_operator_registration_pending_name_uidx
  on public.erekon_operator_registration_requests(eligible_name_id)
  where status = 'pending';
create unique index erekon_operator_registration_pending_username_uidx
  on public.erekon_operator_registration_requests(username)
  where status = 'pending';
create index erekon_operator_registration_requests_status_created_idx
  on public.erekon_operator_registration_requests(status, created_at desc);

alter table public.erekon_operator_eligible_names enable row level security;
alter table public.erekon_operator_registration_requests enable row level security;
revoke all on table public.erekon_operator_eligible_names from anon, authenticated;
revoke all on table public.erekon_operator_registration_requests from anon, authenticated;
grant all on table public.erekon_operator_eligible_names to service_role;
grant all on table public.erekon_operator_registration_requests to service_role;

comment on table public.erekon_operator_eligible_names is 'Daftar nama Operator Bidang Aset yang diizinkan Admin untuk mendaftar; setiap nama hanya dapat dipakai satu akun.';
comment on table public.erekon_operator_registration_requests is 'Permohonan akun Operator; kredensial hanya disimpan sebagai hash PBKDF2 dan akun belum aktif sebelum persetujuan Admin.';
