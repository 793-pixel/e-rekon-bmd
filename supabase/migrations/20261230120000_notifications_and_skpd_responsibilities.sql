create table if not exists public.erekon_skpd_responsibilities (
  skpd_id text primary key,
  eligible_operator_name_id uuid not null references public.erekon_operator_eligible_names(id) on delete restrict,
  assigned_by uuid references public.erekon_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists erekon_skpd_responsibilities_operator_idx on public.erekon_skpd_responsibilities(eligible_operator_name_id);
alter table public.erekon_skpd_responsibilities enable row level security;
revoke all on public.erekon_skpd_responsibilities from anon, authenticated;
grant all on public.erekon_skpd_responsibilities to service_role;

create table if not exists public.erekon_notifications (
  id uuid primary key default gen_random_uuid(),
  event_key text not null,
  recipient_role text not null check (recipient_role in ('admin','operator')),
  recipient_user_id uuid references public.erekon_users(id) on delete cascade,
  recipient_eligible_name_id uuid references public.erekon_operator_eligible_names(id) on delete cascade,
  skpd_id text,
  period text,
  event_type text not null,
  title text not null,
  message text not null,
  note text,
  actor_user_id uuid references public.erekon_users(id) on delete set null,
  actor_name text,
  created_at timestamptz not null default now(),
  constraint erekon_notifications_recipient_check check (
    (recipient_role='admin' and recipient_user_id is null and recipient_eligible_name_id is null)
    or (recipient_role='operator' and ((recipient_user_id is not null)::int + (recipient_eligible_name_id is not null)::int = 1))
  )
);
create index if not exists erekon_notifications_user_created_idx on public.erekon_notifications(recipient_user_id,created_at desc);
create index if not exists erekon_notifications_eligible_created_idx on public.erekon_notifications(recipient_eligible_name_id,created_at desc);
create index if not exists erekon_notifications_admin_created_idx on public.erekon_notifications(recipient_role,created_at desc);

create table if not exists public.erekon_notification_reads (
  notification_id uuid not null references public.erekon_notifications(id) on delete cascade,
  user_id uuid not null references public.erekon_users(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key(notification_id,user_id)
);
alter table public.erekon_notifications enable row level security;
alter table public.erekon_notification_reads enable row level security;
revoke all on public.erekon_notifications, public.erekon_notification_reads from anon, authenticated;
grant all on public.erekon_notifications, public.erekon_notification_reads to service_role;
