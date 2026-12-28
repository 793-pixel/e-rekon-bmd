create table public.erekon_operator_registration_attempts (
  ip_key text primary key,
  attempts integer not null default 0 check (attempts >= 0),
  window_started_at timestamptz not null default now(),
  blocked_until timestamptz
);
alter table public.erekon_operator_registration_attempts enable row level security;
revoke all on table public.erekon_operator_registration_attempts from public, anon, authenticated;
grant all on table public.erekon_operator_registration_attempts to service_role;

create or replace function public.erekon_operator_registration_ip_check(p_ip_key text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_row public.erekon_operator_registration_attempts%rowtype;
begin
  if coalesce(p_ip_key, '') = '' then return jsonb_build_object('blocked', false); end if;
  select * into v_row from public.erekon_operator_registration_attempts where ip_key = left(p_ip_key, 128);
  if not found then return jsonb_build_object('blocked', false); end if;
  if v_row.window_started_at < now() - interval '15 minutes' then
    delete from public.erekon_operator_registration_attempts where ip_key = v_row.ip_key;
    return jsonb_build_object('blocked', false);
  end if;
  return jsonb_build_object('blocked', v_row.blocked_until is not null and v_row.blocked_until > now());
end;
$$;

create or replace function public.erekon_operator_registration_ip_failure(p_ip_key text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_row public.erekon_operator_registration_attempts%rowtype;
begin
  if coalesce(p_ip_key, '') = '' then return jsonb_build_object('blocked', false); end if;
  insert into public.erekon_operator_registration_attempts(ip_key, attempts, window_started_at)
  values (left(p_ip_key, 128), 1, now())
  on conflict (ip_key) do update
    set attempts = case when public.erekon_operator_registration_attempts.window_started_at < now() - interval '15 minutes' then 1 else public.erekon_operator_registration_attempts.attempts + 1 end,
        window_started_at = case when public.erekon_operator_registration_attempts.window_started_at < now() - interval '15 minutes' then now() else public.erekon_operator_registration_attempts.window_started_at end,
        blocked_until = case when public.erekon_operator_registration_attempts.window_started_at < now() - interval '15 minutes' then null when public.erekon_operator_registration_attempts.attempts + 1 >= 5 then now() + interval '15 minutes' else public.erekon_operator_registration_attempts.blocked_until end
  returning * into v_row;
  return jsonb_build_object('blocked', v_row.blocked_until is not null and v_row.blocked_until > now());
end;
$$;

revoke all on function public.erekon_operator_registration_ip_check(text) from public, anon, authenticated;
revoke all on function public.erekon_operator_registration_ip_failure(text) from public, anon, authenticated;
grant execute on function public.erekon_operator_registration_ip_check(text) to service_role;
grant execute on function public.erekon_operator_registration_ip_failure(text) to service_role;
