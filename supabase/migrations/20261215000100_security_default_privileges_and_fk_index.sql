-- E-REKON BMD security hardening.
-- New objects created by the postgres migration owner in public remain backend-only.
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated;

-- Cover the updated_by foreign key for efficient joins and parent-row updates/deletes.
CREATE INDEX IF NOT EXISTS erekon_application_state_updated_by_idx
  ON public.erekon_application_state(updated_by);
