create or replace function public.erekon_deactivate_operator(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user public.erekon_users%rowtype;
begin
  update public.erekon_users
     set active = false
   where id = p_user_id
     and role = 'operator'
   returning * into v_user;

  if not found then
    raise exception 'Akun operator tidak ditemukan';
  end if;

  update public.erekon_operator_eligible_names
     set active = false
   where claimed_by = p_user_id;

  delete from public.erekon_sessions
   where user_id = p_user_id;

  return jsonb_build_object(
    'id', v_user.id,
    'display_name', v_user.display_name,
    'username', v_user.username,
    'role', v_user.role,
    'active', v_user.active,
    'must_change_password', v_user.must_change_password,
    'created_at', v_user.created_at,
    'last_login_at', v_user.last_login_at
  );
end;
$$;

revoke all on function public.erekon_deactivate_operator(uuid) from public, anon, authenticated;
grant execute on function public.erekon_deactivate_operator(uuid) to service_role;
comment on function public.erekon_deactivate_operator(uuid) is
  'Atomically deactivates a departed Operator, closes their eligible-name registration entry, and revokes all active sessions. Keeps user and audit history.';
