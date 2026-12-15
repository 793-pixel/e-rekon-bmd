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


-- Verify password update and revocation of all other sessions are atomic.
INSERT INTO public.erekon_users (
  id, display_name, username, role, active, password_salt, password_hash,
  password_iterations, must_change_password
) VALUES (
  '11111111-1111-4111-8111-111111111111', 'Security Test', 'security.test',
  'admin', true, repeat('b', 64), repeat('a', 64), 120000, true
);

INSERT INTO public.erekon_sessions (token_hash, user_id, expires_at)
VALUES
  (repeat('c', 64), '11111111-1111-4111-8111-111111111111', now() + interval '1 hour'),
  (repeat('d', 64), '11111111-1111-4111-8111-111111111111', now() + interval '1 hour');

SELECT public.erekon_change_password(
  '11111111-1111-4111-8111-111111111111',
  repeat('c', 64), repeat('e', 64), repeat('f', 64), 600000
);

DO $$
DECLARE
  v_user public.erekon_users%rowtype;
  v_sessions integer;
BEGIN
  SELECT * INTO v_user FROM public.erekon_users
  WHERE id = '11111111-1111-4111-8111-111111111111';
  SELECT count(*) INTO v_sessions FROM public.erekon_sessions
  WHERE user_id = v_user.id;
  IF v_user.password_hash <> repeat('f', 64)
     OR v_user.password_iterations <> 600000
     OR v_user.must_change_password THEN
    RAISE EXCEPTION 'password change did not update account fields';
  END IF;
  IF v_sessions <> 1 OR NOT EXISTS (
    SELECT 1 FROM public.erekon_sessions
    WHERE user_id = v_user.id AND token_hash = repeat('c', 64)
  ) THEN
    RAISE EXCEPTION 'password change must preserve only the current session';
  END IF;
END $$;

DO $$
DECLARE
  v_user public.erekon_users%rowtype;
BEGIN
  BEGIN
    PERFORM public.erekon_change_password(
      '11111111-1111-4111-8111-111111111111',
      repeat('9', 64), repeat('8', 64), repeat('7', 64), 600000
    );
    RAISE EXCEPTION 'expected invalid current session to abort password change';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'expected invalid current session to abort password change' THEN
      RAISE;
    END IF;
  END;
  SELECT * INTO v_user FROM public.erekon_users
  WHERE id = '11111111-1111-4111-8111-111111111111';
  IF v_user.password_hash <> repeat('f', 64) THEN
    RAISE EXCEPTION 'failed password change must leave the password unchanged';
  END IF;
END $$;
