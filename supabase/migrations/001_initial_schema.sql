-- Growvia AI Initial Database Schema
-- PostgreSQL / Supabase Migration

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Helper function for updated_at timestamps
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT 'Saumya Bansal',
  email TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', 'Saumya Bansal'),
    COALESCE(NEW.email, '')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 2. leads
CREATE TABLE IF NOT EXISTS public.leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  business_name TEXT NOT NULL,
  industry TEXT NOT NULL,
  country TEXT NOT NULL,
  city TEXT NOT NULL DEFAULT '',
  website_url TEXT,
  normalized_website TEXT,
  email TEXT,
  phone TEXT,
  instagram_url TEXT,
  linkedin_url TEXT,
  source_url TEXT NOT NULL,
  verification_status TEXT NOT NULL DEFAULT 'unverified'
    CHECK (verification_status IN ('verified', 'partial', 'unverified')),
  website_status TEXT NOT NULL DEFAULT 'unknown'
    CHECK (website_status IN ('active', 'inactive', 'no_website', 'unreachable', 'unknown')),
  lead_score INTEGER NOT NULL DEFAULT 0 CHECK (lead_score >= 0 AND lead_score <= 100),
  lead_status TEXT NOT NULL DEFAULT 'new'
    CHECK (lead_status IN (
      'new', 'audited', 'draft_ready', 'contacted', 'replied',
      'interested', 'meeting_booked', 'proposal_sent', 'converted',
      'not_interested', 'do_not_contact'
    )),
  assigned_agent TEXT NOT NULL DEFAULT 'lead_hunter',
  notes TEXT NOT NULL DEFAULT '',
  discovered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT leads_owner_normalized_website_unique UNIQUE (owner_id, normalized_website)
);

CREATE INDEX IF NOT EXISTS idx_leads_owner_status ON public.leads(owner_id, lead_status);
CREATE INDEX IF NOT EXISTS idx_leads_owner_score ON public.leads(owner_id, lead_score DESC);
CREATE INDEX IF NOT EXISTS idx_leads_owner_location ON public.leads(owner_id, country, city, industry);
CREATE INDEX IF NOT EXISTS idx_leads_email ON public.leads(email) WHERE email IS NOT NULL;

DROP TRIGGER IF EXISTS trg_leads_updated_at ON public.leads;
CREATE TRIGGER trg_leads_updated_at
  BEFORE UPDATE ON public.leads
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. audits
CREATE TABLE IF NOT EXISTS public.audits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  website_url TEXT,
  performance_score INTEGER CHECK (performance_score >= 0 AND performance_score <= 100),
  seo_score INTEGER CHECK (seo_score >= 0 AND seo_score <= 100),
  mobile_status TEXT NOT NULL DEFAULT 'unknown',
  security_status TEXT NOT NULL DEFAULT 'unknown',
  issues JSONB NOT NULL DEFAULT '[]'::jsonb,
  recommendations JSONB NOT NULL DEFAULT '[]'::jsonb,
  audit_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (audit_status IN ('pending', 'completed', 'incomplete', 'opportunity_report', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audits_lead_id ON public.audits(lead_id, created_at DESC);

-- 4. messages
CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  message_type TEXT NOT NULL
    CHECK (message_type IN (
      'cold_email', 'whatsapp', 'linkedin', 'followup_email',
      'followup_message', 'website_proposal', 'service_recommendation',
      'project_proposal', 'quotation', 'meeting_request', 'suggested_reply'
    )),
  subject TEXT NOT NULL DEFAULT '',
  message_body TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'hi')),
  generation_status TEXT NOT NULL DEFAULT 'generated'
    CHECK (generation_status IN ('pending', 'generated', 'failed')),
  approval_status TEXT NOT NULL DEFAULT 'draft'
    CHECK (approval_status IN ('draft', 'approved', 'sent', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_messages_lead_id ON public.messages(lead_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_approval ON public.messages(owner_id, approval_status);

-- 5. email_logs
CREATE TABLE IF NOT EXISTS public.email_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  recipient_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  email_body TEXT NOT NULL,
  provider_message_id TEXT,
  sending_status TEXT NOT NULL DEFAULT 'queued'
    CHECK (sending_status IN ('queued', 'sent', 'failed', 'blocked')),
  sent_at TIMESTAMPTZ,
  error_message TEXT
);

CREATE INDEX IF NOT EXISTS idx_email_logs_lead_id ON public.email_logs(lead_id);
CREATE INDEX IF NOT EXISTS idx_email_logs_sent_at ON public.email_logs(owner_id, sent_at DESC);

-- 6. conversations
CREATE TABLE IF NOT EXISTS public.conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  email_thread_id TEXT,
  message_content TEXT NOT NULL,
  sender_type TEXT NOT NULL CHECK (sender_type IN ('owner', 'lead', 'system')),
  reply_category TEXT
    CHECK (reply_category IS NULL OR reply_category IN (
      'Interested', 'Not Interested', 'Need More Information',
      'Price Concern', 'Meeting Request', 'Follow-up Later', 'Unclear'
    )),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_conversations_lead_id ON public.conversations(lead_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_conversations_thread ON public.conversations(email_thread_id) WHERE email_thread_id IS NOT NULL;

-- 7. followups
CREATE TABLE IF NOT EXISTS public.followups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  followup_date TIMESTAMPTZ NOT NULL,
  followup_type TEXT NOT NULL DEFAULT 'email',
  followup_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (followup_status IN ('pending', 'completed', 'cancelled', 'skipped')),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_followups_due ON public.followups(owner_id, followup_status, followup_date);

-- 8. proposals
CREATE TABLE IF NOT EXISTS public.proposals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  service_name TEXT NOT NULL,
  proposal_content TEXT NOT NULL,
  quoted_price TEXT NOT NULL DEFAULT 'To Be Confirmed',
  proposal_status TEXT NOT NULL DEFAULT 'draft'
    CHECK (proposal_status IN ('draft', 'approved', 'sent', 'accepted', 'declined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_proposals_lead_id ON public.proposals(lead_id, created_at DESC);

-- 9. meetings
CREATE TABLE IF NOT EXISTS public.meetings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  calendar_event_id TEXT,
  meeting_date TIMESTAMPTZ NOT NULL,
  meeting_status TEXT NOT NULL DEFAULT 'proposed'
    CHECK (meeting_status IN ('proposed', 'confirmed', 'completed', 'cancelled')),
  meeting_notes TEXT NOT NULL DEFAULT '',
  CONSTRAINT meetings_calendar_event_unique UNIQUE (owner_id, calendar_event_id)
);

CREATE INDEX IF NOT EXISTS idx_meetings_lead_id ON public.meetings(lead_id, meeting_date);

-- 10. automation_logs
CREATE TABLE IF NOT EXISTS public.automation_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workflow_name TEXT NOT NULL,
  agent_name TEXT NOT NULL,
  execution_status TEXT NOT NULL
    CHECK (execution_status IN ('running', 'completed', 'failed', 'paused', 'cancelled')),
  input_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  output_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  error_message TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_automation_logs_started ON public.automation_logs(owner_id, started_at DESC);

-- 11. settings (non-secret application settings only)
CREATE TABLE IF NOT EXISTS public.settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  setting_key TEXT NOT NULL,
  setting_value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT settings_owner_key_unique UNIQUE (owner_id, setting_key)
);

DROP TRIGGER IF EXISTS trg_settings_updated_at ON public.settings;
CREATE TRIGGER trg_settings_updated_at
  BEFORE UPDATE ON public.settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 12. suppression_list
CREATE TABLE IF NOT EXISTS public.suppression_list (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT 'opt_out',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT suppression_owner_email_unique UNIQUE (owner_id, email)
);

-- Server-only Google OAuth token storage (never accessible from browser/anon/authenticated client)
CREATE TABLE IF NOT EXISTS public.google_oauth_tokens (
  owner_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  google_email TEXT,
  access_token TEXT,
  refresh_token TEXT,
  expiry_date BIGINT,
  scope TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_google_oauth_tokens_updated_at ON public.google_oauth_tokens;
CREATE TRIGGER trg_google_oauth_tokens_updated_at
  BEFORE UPDATE ON public.google_oauth_tokens
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ==========================================
-- ROW LEVEL SECURITY (RLS)
-- ==========================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.followups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automation_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppression_list ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.google_oauth_tokens ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Owner can manage own profile" ON public.profiles;
CREATE POLICY "Owner can manage own profile"
  ON public.profiles FOR ALL USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Owner can manage own leads" ON public.leads;
CREATE POLICY "Owner can manage own leads"
  ON public.leads FOR ALL USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Owner can manage own audits" ON public.audits;
CREATE POLICY "Owner can manage own audits"
  ON public.audits FOR ALL USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Owner can manage own messages" ON public.messages;
CREATE POLICY "Owner can manage own messages"
  ON public.messages FOR ALL USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Owner can manage own email_logs" ON public.email_logs;
CREATE POLICY "Owner can manage own email_logs"
  ON public.email_logs FOR ALL USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Owner can manage own conversations" ON public.conversations;
CREATE POLICY "Owner can manage own conversations"
  ON public.conversations FOR ALL USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Owner can manage own followups" ON public.followups;
CREATE POLICY "Owner can manage own followups"
  ON public.followups FOR ALL USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Owner can manage own proposals" ON public.proposals;
CREATE POLICY "Owner can manage own proposals"
  ON public.proposals FOR ALL USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Owner can manage own meetings" ON public.meetings;
CREATE POLICY "Owner can manage own meetings"
  ON public.meetings FOR ALL USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Owner can manage own automation_logs" ON public.automation_logs;
CREATE POLICY "Owner can manage own automation_logs"
  ON public.automation_logs FOR ALL USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Owner can manage own settings" ON public.settings;
CREATE POLICY "Owner can manage own settings"
  ON public.settings FOR ALL USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Owner can manage own suppression_list" ON public.suppression_list;
CREATE POLICY "Owner can manage own suppression_list"
  ON public.suppression_list FOR ALL USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "No client access to google_oauth_tokens" ON public.google_oauth_tokens;
CREATE POLICY "No client access to google_oauth_tokens"
  ON public.google_oauth_tokens FOR ALL USING (false) WITH CHECK (false);

