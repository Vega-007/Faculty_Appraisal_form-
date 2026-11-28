-- ====================================================================
-- UNIVERSAL GRADING CONFIGURATION TABLE & RLS POLICIES
-- ====================================================================

CREATE TABLE IF NOT EXISTS public.grading_config (
  id VARCHAR(50) PRIMARY KEY DEFAULT 'default',
  category_max_scores JSONB NOT NULL DEFAULT '{"cat1": 110, "cat2": 50, "cat3": 190, "total": 350}'::jsonb,
  designation_thresholds JSONB NOT NULL DEFAULT '{
    "Professor": {"gradeAMinExclusive": 275, "gradeBMin": 210, "label": "Professor / HOD / HOI"},
    "Associate Professor": {"gradeAMinExclusive": 255, "gradeBMin": 190, "label": "Associate Professor"},
    "Assistant Professor": {"gradeAMinExclusive": 240, "gradeBMin": 175, "label": "Assistant Professor"}
  }'::jsonb,
  criteria JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_by VARCHAR(255) DEFAULT 'System',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.grading_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public full access on grading_config" ON public.grading_config;
CREATE POLICY "Allow public full access on grading_config"
  ON public.grading_config
  FOR ALL
  TO public
  USING (true)
  WITH CHECK (true);

GRANT ALL ON TABLE public.grading_config TO anon, authenticated, service_role;

INSERT INTO public.grading_config (id, category_max_scores, designation_thresholds, updated_by)
VALUES (
  'default',
  '{"cat1": 110, "cat2": 50, "cat3": 190, "total": 350}'::jsonb,
  '{
    "Professor": {"gradeAMinExclusive": 275, "gradeBMin": 210, "label": "Professor / HOD / HOI"},
    "Associate Professor": {"gradeAMinExclusive": 255, "gradeBMin": 190, "label": "Associate Professor"},
    "Assistant Professor": {"gradeAMinExclusive": 240, "gradeBMin": 175, "label": "Assistant Professor"}
  }'::jsonb,
  'Official API 2025 Migration'
)
ON CONFLICT (id) DO NOTHING;
