-- Grant API and table permissions to anon, authenticated, and service_role
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL ROUTINES IN SCHEMA public TO anon, authenticated, service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON ROUTINES TO anon, authenticated, service_role;

-- Ensure RLS allows full operations
DROP POLICY IF EXISTS "Allow public full access on profiles" ON public.profiles;
CREATE POLICY "Allow public full access on profiles" ON public.profiles FOR ALL TO public USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public full access on monthly_windows" ON public.monthly_windows;
CREATE POLICY "Allow public full access on monthly_windows" ON public.monthly_windows FOR ALL TO public USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public full access on appraisals" ON public.appraisals;
CREATE POLICY "Allow public full access on appraisals" ON public.appraisals FOR ALL TO public USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public full access on audit_logs" ON public.audit_logs;
CREATE POLICY "Allow public full access on audit_logs" ON public.audit_logs FOR ALL TO public USING (true) WITH CHECK (true);
