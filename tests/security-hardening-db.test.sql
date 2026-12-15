-- Executed against a disposable PostgreSQL service in GitHub Actions.
DO $$
BEGIN
  IF NOT has_table_privilege('anon', 'public.erekon_login_ip_attempts', 'SELECT') THEN
    NULL;
  ELSE
    RAISE EXCEPTION 'anon must not read login IP attempts';
  END IF;
  IF has_table_privilege('authenticated', 'public.erekon_login_ip_attempts', 'SELECT') THEN
    RAISE EXCEPTION 'authenticated must not read login IP attempts';
  END IF;
  IF has_function_privilege('anon', 'public.erekon_login_ip_check(text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon must not execute IP throttle RPC';
  END IF;
  IF NOT has_function_privilege('service_role', 'public.erekon_login_ip_check(text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'service_role must execute IP throttle RPC';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='erekon_sessions'
      AND column_name='created_at' AND column_default IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'sessions.created_at default is required';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='erekon_users'
      AND column_name='password_iterations'
      AND column_default LIKE '%600000%'
  ) THEN
    RAISE EXCEPTION 'new password hashes must default to 600000 iterations';
  END IF;
END $$;

DO $$
DECLARE
  v jsonb;
  i integer;
  k text := repeat('a', 64);
BEGIN
  v := public.erekon_login_ip_check(k);
  IF coalesce((v->>'blocked')::boolean, true) THEN
    RAISE EXCEPTION 'new IP key must not start blocked';
  END IF;

  FOR i IN 1..29 LOOP
    PERFORM public.erekon_login_ip_failure(k);
  END LOOP;
  v := public.erekon_login_ip_check(k);
  IF coalesce((v->>'blocked')::boolean, true) THEN
    RAISE EXCEPTION 'IP must not be blocked before 30 failures';
  END IF;

  PERFORM public.erekon_login_ip_failure(k);
  v := public.erekon_login_ip_check(k);
  IF NOT coalesce((v->>'blocked')::boolean, false) THEN
    RAISE EXCEPTION 'IP must be blocked at 30 failures';
  END IF;

  PERFORM public.erekon_login_ip_success(k);
  v := public.erekon_login_ip_check(k);
  IF coalesce((v->>'blocked')::boolean, true) THEN
    RAISE EXCEPTION 'successful login must clear IP throttle';
  END IF;
END $$;

SELECT 'OK: migration schema, privileges, session timestamp, password work factor and IP throttle behavior passed' AS result;
