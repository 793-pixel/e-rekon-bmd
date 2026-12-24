create table if not exists public.erekon_reconciliation_status (
  id uuid primary key default gen_random_uuid(),
  skpd_id text not null,
  period text not null,
  status text not null default 'dalam_proses'
    check (status in ('dalam_proses','menunggu_verifikasi','selesai','perlu_perbaikan')),
  submitted_revision bigint,
  submitted_by uuid references public.erekon_users(id) on delete set null,
  submitted_at timestamptz,
  verified_by uuid references public.erekon_users(id) on delete set null,
  verified_at timestamptz,
  note text,
  updated_at timestamptz not null default now(),
  unique (skpd_id, period)
);
create index if not exists erekon_reconciliation_status_period_idx
  on public.erekon_reconciliation_status(period, status);
alter table public.erekon_reconciliation_status enable row level security;
revoke all on public.erekon_reconciliation_status from anon, authenticated;
grant all on public.erekon_reconciliation_status to service_role;
