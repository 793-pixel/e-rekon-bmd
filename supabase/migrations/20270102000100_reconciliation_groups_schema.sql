-- Isolated Preview schema for grouped reconciliation. No production group/operator rows are copied.
create table public.erekon_reconciliation_groups (
  id text primary key check (id ~ '^[a-z0-9_]+$'),
  name text not null unique,
  operator_user_id uuid references public.erekon_users(id) on delete restrict,
  operator_eligible_name_id uuid references public.erekon_operator_eligible_names(id) on delete restrict,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.erekon_reconciliation_group_members (
  group_id text not null references public.erekon_reconciliation_groups(id) on delete restrict,
  skpd_id text not null,
  created_at timestamptz not null default now(),
  primary key (group_id,skpd_id),
  constraint erekon_reconciliation_group_members_skpd_unique unique (skpd_id)
);
create index erekon_group_members_group_idx on public.erekon_reconciliation_group_members(group_id);
create table public.erekon_group_reconciliation_status (
  id uuid primary key default gen_random_uuid(),
  group_id text not null references public.erekon_reconciliation_groups(id) on delete restrict,
  period text not null,
  status text not null default 'belum_mulai' check (status in ('belum_mulai','dalam_proses','menunggu_verifikasi','disetujui_menunggu_bar','perlu_perbaikan','selesai')),
  submitted_revision bigint,
  submitted_fingerprint text,
  submitted_by uuid references public.erekon_users(id) on delete set null,
  submitted_at timestamptz,
  verified_by uuid references public.erekon_users(id) on delete set null,
  verified_at timestamptz,
  note text,
  bar_object_path text,
  bar_file_name text,
  bar_file_size bigint,
  bar_uploaded_by uuid references public.erekon_users(id) on delete set null,
  bar_uploaded_at timestamptz,
  bar_status text not null default 'belum_diunggah' check (bar_status in ('belum_diunggah','menunggu_verifikasi','disetujui','perlu_perbaikan')),
  bar_verified_by uuid references public.erekon_users(id) on delete set null,
  bar_verified_at timestamptz,
  bar_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint erekon_group_reconciliation_status_group_id_unique unique (group_id,id),
  constraint erekon_group_reconciliation_status_period_unique unique (group_id,period),
  constraint erekon_group_reconciliation_status_bar_size_check check (bar_file_size is null or (bar_file_size > 0 and bar_file_size < 50000000))
);
create index erekon_group_status_period_idx on public.erekon_group_reconciliation_status(period,status);
create table public.erekon_group_member_checks (
  group_status_id uuid not null,
  group_id text not null,
  skpd_id text not null,
  check_status text not null default 'belum_diperiksa' check (check_status in ('belum_diperiksa','sesuai','selisih','perlu_perbaikan')),
  differences jsonb not null default '[]'::jsonb,
  submitted_fingerprint text,
  checked_at timestamptz,
  note text,
  updated_at timestamptz not null default now(),
  primary key (group_status_id,skpd_id),
  constraint erekon_group_member_checks_status_group_fk foreign key (group_id,group_status_id) references public.erekon_group_reconciliation_status(group_id,id) on delete cascade,
  constraint erekon_group_member_checks_member_fk foreign key (group_id,skpd_id) references public.erekon_reconciliation_group_members(group_id,skpd_id) on delete restrict
);
create index erekon_group_member_checks_skpd_idx on public.erekon_group_member_checks(skpd_id);
alter table public.erekon_reconciliation_groups enable row level security;
alter table public.erekon_reconciliation_group_members enable row level security;
alter table public.erekon_group_reconciliation_status enable row level security;
alter table public.erekon_group_member_checks enable row level security;
revoke all on public.erekon_reconciliation_groups,public.erekon_reconciliation_group_members,public.erekon_group_reconciliation_status,public.erekon_group_member_checks from public,anon,authenticated;
grant all on public.erekon_reconciliation_groups,public.erekon_reconciliation_group_members,public.erekon_group_reconciliation_status,public.erekon_group_member_checks to service_role;
comment on table public.erekon_reconciliation_groups is 'Kelompok rekonsiliasi gabungan; data Preview terpisah dan tanpa seed produksi.';
comment on table public.erekon_reconciliation_group_members is 'Daftar SKPD anggota kelompok; setiap SKPD hanya dapat menjadi anggota satu kelompok.';
comment on table public.erekon_group_reconciliation_status is 'Status rekonsiliasi gabungan per kelompok dan periode, termasuk verifikasi serta dokumen BAR.';
comment on table public.erekon_group_member_checks is 'Hasil pemeriksaan tiap SKPD anggota dalam satu proses rekonsiliasi kelompok.';
