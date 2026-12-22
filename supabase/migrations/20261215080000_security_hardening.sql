-- Security hardening for the E-REKON API.
-- Apply only to an isolated Preview database after review; do not run against the shared live project.

create table if not exists public.erekon_login_ip_attempts (
  ip_key text primary key check (ip_key ~ '^[a-f0-9]{64}$'),
  attempts integer not null default 0 check (attempts >= 0),
  window_started_at timestamptz not null default now(),
  blocked_until timestamptz
);
alter table public.erekon_login_ip_attempts enable row level security;
revoke all on public.erekon_login_ip_attempts from public, anon, authenticated;

create or replace function public.erekon_login_ip_check(p_ip_key text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_row public.erekon_login_ip_attempts%rowtype;
begin
  if p_ip_key !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('blocked', false);
  end if;
  select * into v_row from public.erekon_login_ip_attempts where ip_key = p_ip_key;
  if not found then return jsonb_build_object('blocked', false); end if;
  if v_row.blocked_until is not null and v_row.blocked_until <= now() then
    delete from public.erekon_login_ip_attempts where ip_key = v_row.ip_key;
    return jsonb_build_object('blocked', false);
  end if;
  return jsonb_build_object('blocked', v_row.blocked_until is not null and v_row.blocked_until > now(),
                            'blockedUntil', v_row.blocked_until);
end;
$$;

create or replace function public.erekon_login_ip_failure(p_ip_key text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_row public.erekon_login_ip_attempts%rowtype;
begin
  if p_ip_key !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('blocked', false);
  end if;
  delete from public.erekon_login_attempts where window_started_at < now() - interval '1 day';
  delete from public.erekon_login_ip_attempts where window_started_at < now() - interval '1 day';
  insert into public.erekon_login_ip_attempts(ip_key, attempts, window_started_at)
  values (p_ip_key, 1, now())
  on conflict (ip_key) do update
    set attempts = case
          when public.erekon_login_ip_attempts.window_started_at < now() - interval '15 minutes' then 1
          else public.erekon_login_ip_attempts.attempts + 1 end,
        window_started_at = case
          when public.erekon_login_ip_attempts.window_started_at < now() - interval '15 minutes' then now()
          else public.erekon_login_ip_attempts.window_started_at end,
        blocked_until = case
          when public.erekon_login_ip_attempts.window_started_at < now() - interval '15 minutes' then null
          when public.erekon_login_ip_attempts.attempts + 1 >= 30 then now() + interval '15 minutes'
          else public.erekon_login_ip_attempts.blocked_until end
  returning * into v_row;
  return jsonb_build_object('blocked', v_row.blocked_until is not null and v_row.blocked_until > now(),
                            'blockedUntil', v_row.blocked_until);
end;
$$;

create or replace function public.erekon_login_ip_success(p_ip_key text)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  delete from public.erekon_login_ip_attempts where ip_key = p_ip_key;
$$;

revoke all on function public.erekon_login_ip_check(text) from public, anon, authenticated;
revoke all on function public.erekon_login_ip_failure(text) from public, anon, authenticated;
revoke all on function public.erekon_login_ip_success(text) from public, anon, authenticated;
grant execute on function public.erekon_login_ip_check(text) to service_role;
grant execute on function public.erekon_login_ip_failure(text) to service_role;
grant execute on function public.erekon_login_ip_success(text) to service_role;

-- Preserve compatibility with any existing stronger hashes while enforcing the legacy floor.
alter table public.erekon_users
  alter column password_iterations set default 600000;
alter table public.erekon_users
  add constraint erekon_users_password_iterations_bound
  check (password_iterations >= 120000) not valid;
alter table public.erekon_users
  validate constraint erekon_users_password_iterations_bound;

-- Change the password and revoke other sessions atomically.
create or replace function public.erekon_change_password(
  p_user_id uuid,
  p_current_token_hash text,
  p_password_salt text,
  p_password_hash text,
  p_password_iterations integer
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_password_iterations <> 600000
     or p_password_salt !~ '^[a-f0-9]{64}$'
     or p_password_hash !~ '^[a-f0-9]{64}$'
     or p_current_token_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'Password fields are invalid.';
  end if;

  if not exists (
    select 1 from public.erekon_sessions
    where token_hash = p_current_token_hash and user_id = p_user_id
  ) then
    raise exception 'Current session is no longer valid.';
  end if;

  update public.erekon_users
  set password_salt = p_password_salt,
      password_hash = p_password_hash,
      password_iterations = p_password_iterations,
      must_change_password = false
  where id = p_user_id and active = true;

  if not found then
    raise exception 'Active user account was not found.';
  end if;

  delete from public.erekon_sessions
  where user_id = p_user_id and token_hash <> p_current_token_hash;
end;
$$;

revoke all on function public.erekon_change_password(uuid, text, text, text, integer) from public, anon, authenticated;
grant execute on function public.erekon_change_password(uuid, text, text, text, integer) to service_role;
