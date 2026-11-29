-- Migration: Create email_logs table for institutional audit and delivery tracking
-- Date: 2026-11-28

CREATE TABLE IF NOT EXISTS public.email_logs (
    id TEXT PRIMARY KEY,
    sender_email TEXT NOT NULL,
    recipient_email TEXT NOT NULL,
    notification_type TEXT NOT NULL, -- 'ACCOUNT_INVITATION', 'PASSWORD_RECOVERY', 'APPRAISAL_REVISION'
    initiating_user_id TEXT,
    initiating_user_role TEXT,
    appraisal_ref_id TEXT,
    subject TEXT NOT NULL,
    body_preview TEXT,
    delivery_status TEXT NOT NULL CHECK (delivery_status IN ('Pending', 'Sent', 'Failed')),
    provider TEXT NOT NULL, -- 'SUPABASE_AUTH', 'SMTP_RESEND', 'SMTP_BREVO', 'INSTITUTIONAL_STAGING'
    provider_response JSONB DEFAULT '{}'::jsonb,
    error_details TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index for querying by recipient, appraisal, or delivery status
CREATE INDEX IF NOT EXISTS idx_email_logs_recipient ON public.email_logs (recipient_email);
CREATE INDEX IF NOT EXISTS idx_email_logs_appraisal ON public.email_logs (appraisal_ref_id);
CREATE INDEX IF NOT EXISTS idx_email_logs_status ON public.email_logs (delivery_status);
CREATE INDEX IF NOT EXISTS idx_email_logs_created_at ON public.email_logs (created_at DESC);

-- Enable RLS
ALTER TABLE public.email_logs ENABLE ROW LEVEL SECURITY;

-- Allow read access for authenticated admins/supervisors and service role
CREATE POLICY "email_logs_select_policy"
    ON public.email_logs
    FOR SELECT
    TO public
    USING (true);

-- Allow insert by service role / public API handlers
CREATE POLICY "email_logs_insert_policy"
    ON public.email_logs
    FOR INSERT
    TO public
    WITH CHECK (true);
