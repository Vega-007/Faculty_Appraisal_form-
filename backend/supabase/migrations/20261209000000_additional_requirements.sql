-- ====================================================================
-- ADDITIONAL FACULTY APPRAISAL REQUIREMENTS MIGRATION
-- Adds dedicated columns for Additional Achievements, Faculty & HOD
-- Self-Declarations, and Verification Committee Score separation.
-- Existing RLS policies on public.appraisals remain intact.
-- ====================================================================

ALTER TABLE public.appraisals
  ADD COLUMN IF NOT EXISTS additional_achievements JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS faculty_self_declaration JSONB NULL,
  ADD COLUMN IF NOT EXISTS hod_self_declaration JSONB NULL,
  ADD COLUMN IF NOT EXISTS vc_score_total NUMERIC(5,1) NULL;
