-- The E-REKON browser uses only the authenticated Edge API with service_role.
-- Remove inherited Data API access so future supabase_admin-owned objects cannot
-- become reachable by anon/authenticated even if their default ACL grants are broad.
REVOKE USAGE ON SCHEMA public FROM PUBLIC;
REVOKE USAGE ON SCHEMA public FROM anon, authenticated;
GRANT USAGE ON SCHEMA public TO service_role;
