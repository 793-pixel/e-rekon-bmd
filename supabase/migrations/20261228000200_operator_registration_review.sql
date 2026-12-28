-- Atomic approval/rejection for Operator self-registration.
create or replace function public.erekon_approve_operator_registration(p_request_id uuid, p_admin_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_request public.erekon_operator_registration_requests%rowtype;
  v_name public.erekon_operator_eligible_names%rowtype;
  v_user_id uuid;
begin
  select * into v_request
  from public.erekon_operator_registration_requests
  where id = p_request_id
  for update;
  if not found or v_request.status <> 'pending' then
    raise exception 'Permohonan tidak ditemukan atau sudah diproses.';
  end if;

  select * into v_name
  from public.erekon_operator_eligible_names
  where id = v_request.eligible_name_id
  for update;
  if not found or not v_name.active or v_name.claimed_by is not null then
    raise exception 'Nama tidak lagi tersedia untuk pendaftaran.';
  end if;

  if exists (select 1 from public.erekon_users where username = v_request.username) then
    raise exception 'Username sudah digunakan oleh akun lain.';
  end if;
  if exists (
    select 1 from public.erekon_users
    where lower(regexp_replace(btrim(display_name), '\s+', ' ', 'g')) = v_name.normalized_name
  ) then
    raise exception 'Nama ini sudah memiliki akun.';
  end if;

  insert into public.erekon_users (
    display_name, username, role, active, password_salt, password_hash,
    password_iterations, must_change_password
  ) values (
    v_name.full_name, v_request.username, 'operator', true, v_request.password_salt,
    v_request.password_hash, v_request.password_iterations, false
  ) returning id into v_user_id;

  update public.erekon_operator_eligible_names
  set claimed_by = v_user_id, claimed_at = now()
  where id = v_name.id;

  update public.erekon_operator_registration_requests
  set status = 'approved', reviewed_by = p_admin_id, reviewed_at = now()
  where id = v_request.id;

  return jsonb_build_object('ok', true, 'userId', v_user_id, 'username', v_request.username, 'displayName', v_name.full_name);
end;
$$;

create or replace function public.erekon_reject_operator_registration(p_request_id uuid, p_admin_id uuid, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_request public.erekon_operator_registration_requests%rowtype;
begin
  select * into v_request
  from public.erekon_operator_registration_requests
  where id = p_request_id
  for update;
  if not found or v_request.status <> 'pending' then
    raise exception 'Permohonan tidak ditemukan atau sudah diproses.';
  end if;

  update public.erekon_operator_registration_requests
  set status = 'rejected', reviewed_by = p_admin_id, reviewed_at = now(),
      rejection_reason = nullif(left(coalesce(p_reason, ''), 250), '')
  where id = v_request.id;

  return jsonb_build_object('ok', true, 'requestId', v_request.id);
end;
$$;

revoke all on function public.erekon_approve_operator_registration(uuid, uuid) from public, anon, authenticated;
revoke all on function public.erekon_reject_operator_registration(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.erekon_approve_operator_registration(uuid, uuid) to service_role;
grant execute on function public.erekon_reject_operator_registration(uuid, uuid, text) to service_role;
