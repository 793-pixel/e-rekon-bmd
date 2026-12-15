-- The Edge Function uses the service role for all privileged application operations.
grant all privileges on table
  public.erekon_users,
  public.erekon_sessions,
  public.erekon_application_state,
  public.erekon_audit_logs
to service_role;

-- Ensure the Edge Function service role can insert audit rows using the identity sequence.
do $$
declare
  v_sequence text;
begin
  select pg_get_serial_sequence('public.erekon_audit_logs', 'id')
    into v_sequence;
  if v_sequence is not null then
    execute format('grant usage, select on sequence %s to service_role', v_sequence::regclass);
  end if;
end;
$$;
