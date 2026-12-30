alter table public.erekon_reconciliation_status
  drop constraint if exists erekon_reconciliation_status_status_check;

alter table public.erekon_reconciliation_status
  add constraint erekon_reconciliation_status_status_check
  check (status in ('dalam_proses','menunggu_verifikasi','disetujui_menunggu_bar','menunggu_verifikasi_bar','selesai','perlu_perbaikan'));

alter table public.erekon_reconciliation_status
  add column if not exists bar_object_path text,
  add column if not exists bar_file_name text,
  add column if not exists bar_file_size bigint,
  add column if not exists bar_uploaded_by uuid references public.erekon_users(id) on delete set null,
  add column if not exists bar_uploaded_at timestamptz,
  add column if not exists bar_status text not null default 'belum_diunggah',
  add column if not exists bar_verified_by uuid references public.erekon_users(id) on delete set null,
  add column if not exists bar_verified_at timestamptz,
  add column if not exists bar_note text;

alter table public.erekon_reconciliation_status
  drop constraint if exists erekon_reconciliation_status_bar_status_check;

alter table public.erekon_reconciliation_status
  add constraint erekon_reconciliation_status_bar_status_check
  check (bar_status in ('belum_diunggah','menunggu_verifikasi','perlu_perbaikan','disetujui'));

create index if not exists erekon_reconciliation_status_bar_period_idx
  on public.erekon_reconciliation_status(period, bar_status);
