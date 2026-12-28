create or replace function public.erekon_delete_operator(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user public.erekon_users%rowtype;
begin
  select * into v_user
  from public.erekon_users
  where id = p_user_id and role = 'operator'
  for update;

  if not found then
    raise exception 'Akun Operator tidak ditemukan.';
  end if;

  update public.erekon_operator_eligible_names
  set claimed_by = null,
      claimed_at = null,
      active = false
  where claimed_by = p_user_id;

  delete from public.erekon_sessions where user_id = p_user_id;
  delete from public.erekon_users where id = p_user_id and role = 'operator';

  return jsonb_build_object('id', v_user.id, 'username', v_user.username);
end;
$$;

revoke all on function public.erekon_delete_operator(uuid) from public, anon, authenticated;
grant execute on function public.erekon_delete_operator(uuid) to service_role;

comment on function public.erekon_delete_operator(uuid) is
  'Atomically deletes an Operator account, revokes sessions, releases and deactivates its eligible name, and preserves audit/registration history.';
