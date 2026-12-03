-- Growvia AI Social Media Manager Module Schema
-- Additive migration: preserves all existing tables and data.

-- 1. brands (Multi-client brand management)
CREATE TABLE IF NOT EXISTS public.brands (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  business_name TEXT NOT NULL,
  website_url TEXT,
  industry TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  products_services TEXT[] NOT NULL DEFAULT '{}',
  target_audience TEXT[] NOT NULL DEFAULT '{}',
  location TEXT NOT NULL DEFAULT '',
  contact_number TEXT,
  email_address TEXT,
  instagram_handle TEXT,
  facebook_page_name TEXT,
  logo_url TEXT,
  primary_color TEXT NOT NULL DEFAULT '#1E3A5F',
  secondary_color TEXT NOT NULL DEFAULT '#3B82F6',
  preferred_fonts TEXT NOT NULL DEFAULT 'Inter, sans-serif',
  tone_of_voice TEXT NOT NULL DEFAULT 'Professional',
  content_language TEXT NOT NULL DEFAULT 'en',
  marketing_objectives TEXT NOT NULL DEFAULT '',
  competitors TEXT[] NOT NULL DEFAULT '{}',
  content_preferences TEXT NOT NULL DEFAULT '',
  restricted_topics TEXT NOT NULL DEFAULT '',
  product_specifications TEXT NOT NULL DEFAULT '',
  reference_assets_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_brands_owner ON public.brands(owner_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_brands_updated_at ON public.brands;
CREATE TRIGGER trg_brands_updated_at
  BEFORE UPDATE ON public.brands
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. brand_knowledge (AI Brand Brain)
CREATE TABLE IF NOT EXISTS public.brand_knowledge (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  brand_id UUID NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  what_business_sells TEXT NOT NULL DEFAULT '',
  who_buys TEXT NOT NULL DEFAULT '',
  pain_points TEXT[] NOT NULL DEFAULT '{}',
  buying_motivations TEXT[] NOT NULL DEFAULT '{}',
  differentiators TEXT[] NOT NULL DEFAULT '{}',
  content_pillars TEXT[] NOT NULL DEFAULT '{}',
  brand_tone TEXT NOT NULL DEFAULT '',
  visual_style TEXT NOT NULL DEFAULT '',
  marketing_strategy TEXT NOT NULL DEFAULT '',
  extracted_source_urls TEXT[] NOT NULL DEFAULT '{}',
  raw_website_summary TEXT NOT NULL DEFAULT '',
  is_approved BOOLEAN NOT NULL DEFAULT false,
  last_analyzed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT brand_knowledge_brand_unique UNIQUE (brand_id)
);

CREATE INDEX IF NOT EXISTS idx_brand_knowledge_owner_brand ON public.brand_knowledge(owner_id, brand_id);

DROP TRIGGER IF EXISTS trg_brand_knowledge_updated_at ON public.brand_knowledge;
CREATE TRIGGER trg_brand_knowledge_updated_at
  BEFORE UPDATE ON public.brand_knowledge
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. social_accounts (Meta Instagram / Facebook account metadata — no secret tokens)
CREATE TABLE IF NOT EXISTS public.social_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  brand_id UUID NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  platform TEXT NOT NULL CHECK (platform IN ('instagram', 'facebook')),
  login_method TEXT NOT NULL DEFAULT 'facebook_login' CHECK (login_method IN ('instagram_login', 'facebook_login')),
  account_id TEXT NOT NULL DEFAULT '',
  account_name TEXT NOT NULL DEFAULT '',
  username TEXT NOT NULL DEFAULT '',
  account_type TEXT NOT NULL DEFAULT 'unknown',
  profile_picture_url TEXT,
  followers_count INTEGER,
  media_count INTEGER,
  granted_scopes TEXT[] NOT NULL DEFAULT '{}',
  connection_status TEXT NOT NULL DEFAULT 'disconnected'
    CHECK (connection_status IN ('connected', 'expired', 'disconnected', 'error')),
  token_expires_at TIMESTAMPTZ,
  last_synced_at TIMESTAMPTZ,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT social_accounts_brand_platform_unique UNIQUE (brand_id, platform)
);

CREATE INDEX IF NOT EXISTS idx_social_accounts_owner_brand ON public.social_accounts(owner_id, brand_id);

DROP TRIGGER IF EXISTS trg_social_accounts_updated_at ON public.social_accounts;
CREATE TRIGGER trg_social_accounts_updated_at
  BEFORE UPDATE ON public.social_accounts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. social_account_credentials (Backend-only encrypted/protected tokens; RLS blocks client access)
CREATE TABLE IF NOT EXISTS public.social_account_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  brand_id UUID NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  social_account_id UUID NOT NULL REFERENCES public.social_accounts(id) ON DELETE CASCADE,
  access_token_encrypted TEXT NOT NULL,
  token_type TEXT NOT NULL DEFAULT 'bearer',
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT social_account_credentials_account_unique UNIQUE (social_account_id)
);

DROP TRIGGER IF EXISTS trg_social_account_credentials_updated_at ON public.social_account_credentials;
CREATE TRIGGER trg_social_account_credentials_updated_at
  BEFORE UPDATE ON public.social_account_credentials
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. social_media_metrics (Daily snapshots from official Meta Insights API)
CREATE TABLE IF NOT EXISTS public.social_media_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  brand_id UUID NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  social_account_id UUID NOT NULL REFERENCES public.social_accounts(id) ON DELETE CASCADE,
  metric_date DATE NOT NULL,
  followers_count INTEGER,
  follower_delta INTEGER,
  reach INTEGER,
  views INTEGER,
  engagement INTEGER,
  likes INTEGER,
  comments INTEGER,
  shares INTEGER,
  saves INTEGER,
  profile_views INTEGER,
  website_clicks INTEGER,
  raw_metrics_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT social_media_metrics_unique UNIQUE (social_account_id, metric_date)
);

CREATE INDEX IF NOT EXISTS idx_social_metrics_brand_date ON public.social_media_metrics(brand_id, metric_date DESC);

-- 6. social_posts (Synced historical & published posts/reels from Meta API)
CREATE TABLE IF NOT EXISTS public.social_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  brand_id UUID NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  social_account_id UUID REFERENCES public.social_accounts(id) ON DELETE SET NULL,
  platform TEXT NOT NULL CHECK (platform IN ('instagram', 'facebook')),
  external_post_id TEXT NOT NULL,
  media_type TEXT NOT NULL DEFAULT 'IMAGE',
  media_product_type TEXT,
  caption TEXT NOT NULL DEFAULT '',
  permalink TEXT,
  thumbnail_url TEXT,
  published_at TIMESTAMPTZ,
  reach INTEGER,
  views INTEGER,
  likes INTEGER,
  comments_count INTEGER,
  shares INTEGER,
  saves INTEGER,
  raw_insights_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT social_posts_external_unique UNIQUE (brand_id, platform, external_post_id)
);

CREATE INDEX IF NOT EXISTS idx_social_posts_brand_pub ON public.social_posts(brand_id, published_at DESC);

DROP TRIGGER IF EXISTS trg_social_posts_updated_at ON public.social_posts;
CREATE TRIGGER trg_social_posts_updated_at
  BEFORE UPDATE ON public.social_posts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 7. content_ideas
CREATE TABLE IF NOT EXISTS public.content_ideas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  brand_id UUID NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  category TEXT NOT NULL DEFAULT 'Product showcase',
  title TEXT NOT NULL,
  hook TEXT NOT NULL DEFAULT '',
  objective TEXT NOT NULL DEFAULT '',
  target_audience TEXT NOT NULL DEFAULT '',
  recommended_format TEXT NOT NULL DEFAULT 'post',
  visual_concept TEXT NOT NULL DEFAULT '',
  caption_suggestion TEXT NOT NULL DEFAULT '',
  cta TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'saved' CHECK (status IN ('generated', 'saved', 'used', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_content_ideas_brand ON public.content_ideas(brand_id, created_at DESC);

-- 8. content_calendar
CREATE TABLE IF NOT EXISTS public.content_calendar (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  brand_id UUID NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  idea_id UUID REFERENCES public.content_ideas(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  topic TEXT NOT NULL DEFAULT '',
  format TEXT NOT NULL DEFAULT 'post' CHECK (format IN ('post', 'carousel', 'reel', 'story')),
  platform TEXT NOT NULL DEFAULT 'instagram' CHECK (platform IN ('instagram', 'facebook', 'both')),
  scheduled_date DATE NOT NULL,
  scheduled_time TEXT NOT NULL DEFAULT '10:00',
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  status TEXT NOT NULL DEFAULT 'idea'
    CHECK (status IN (
      'idea', 'draft', 'generating', 'ready_for_review',
      'approved', 'scheduled', 'publishing', 'published', 'failed'
    )),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_content_calendar_brand_date ON public.content_calendar(brand_id, scheduled_date ASC);

DROP TRIGGER IF EXISTS trg_content_calendar_updated_at ON public.content_calendar;
CREATE TRIGGER trg_content_calendar_updated_at
  BEFORE UPDATE ON public.content_calendar
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 9. media_assets
CREATE TABLE IF NOT EXISTS public.media_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  brand_id UUID NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  asset_type TEXT NOT NULL DEFAULT 'product_photo'
    CHECK (asset_type IN (
      'product_photo', 'factory_video', 'brand_logo', 'background_image',
      'voiceover', 'generated_image', 'generated_reel', 'reference'
    )),
  folder TEXT NOT NULL DEFAULT 'General',
  file_name TEXT NOT NULL,
  file_url TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'image/png',
  file_size_bytes BIGINT NOT NULL DEFAULT 0,
  tags TEXT[] NOT NULL DEFAULT '{}',
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_media_assets_brand ON public.media_assets(brand_id, created_at DESC);

-- 10. content_drafts (Review queue & ready creatives)
CREATE TABLE IF NOT EXISTS public.content_drafts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  brand_id UUID NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  calendar_item_id UUID REFERENCES public.content_calendar(id) ON DELETE SET NULL,
  platform TEXT NOT NULL DEFAULT 'instagram' CHECK (platform IN ('instagram', 'facebook', 'both')),
  format TEXT NOT NULL DEFAULT 'post' CHECK (format IN ('post', 'carousel', 'reel', 'story')),
  title TEXT NOT NULL,
  caption TEXT NOT NULL DEFAULT '',
  hashtags TEXT[] NOT NULL DEFAULT '{}',
  language TEXT NOT NULL DEFAULT 'en',
  media_urls TEXT[] NOT NULL DEFAULT '{}',
  design_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  approval_status TEXT NOT NULL DEFAULT 'ready_for_review'
    CHECK (approval_status IN ('draft', 'ready_for_review', 'approved', 'rejected', 'scheduled', 'published', 'failed')),
  published_permalink TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_content_drafts_brand_status ON public.content_drafts(brand_id, approval_status);

DROP TRIGGER IF EXISTS trg_content_drafts_updated_at ON public.content_drafts;
CREATE TRIGGER trg_content_drafts_updated_at
  BEFORE UPDATE ON public.content_drafts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 11. reel_projects & 12. reel_scenes
CREATE TABLE IF NOT EXISTS public.reel_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  brand_id UUID NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  product_name TEXT NOT NULL DEFAULT '',
  objective TEXT NOT NULL DEFAULT '',
  duration_seconds INTEGER NOT NULL DEFAULT 30,
  language TEXT NOT NULL DEFAULT 'en',
  visual_style TEXT NOT NULL DEFAULT 'Industrial Clean',
  render_mode TEXT NOT NULL DEFAULT 'local_builder' CHECK (render_mode IN ('local_builder', 'external_ai')),
  hook TEXT NOT NULL DEFAULT '',
  full_script TEXT NOT NULL DEFAULT '',
  voiceover_script TEXT NOT NULL DEFAULT '',
  cta TEXT NOT NULL DEFAULT '',
  caption TEXT NOT NULL DEFAULT '',
  hashtags TEXT[] NOT NULL DEFAULT '{}',
  external_prompt TEXT NOT NULL DEFAULT '',
  output_video_url TEXT,
  render_status TEXT NOT NULL DEFAULT 'draft' CHECK (render_status IN ('draft', 'rendering', 'rendered', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reel_projects_brand ON public.reel_projects(brand_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.reel_scenes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reel_project_id UUID NOT NULL REFERENCES public.reel_projects(id) ON DELETE CASCADE,
  scene_order INTEGER NOT NULL,
  duration_seconds INTEGER NOT NULL DEFAULT 5,
  visual_instruction TEXT NOT NULL DEFAULT '',
  on_screen_text TEXT NOT NULL DEFAULT '',
  voiceover_line TEXT NOT NULL DEFAULT '',
  transition_type TEXT NOT NULL DEFAULT 'fade',
  media_asset_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reel_scenes_project ON public.reel_scenes(reel_project_id, scene_order ASC);

-- 13. publishing_jobs
CREATE TABLE IF NOT EXISTS public.publishing_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  brand_id UUID NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  draft_id UUID NOT NULL REFERENCES public.content_drafts(id) ON DELETE CASCADE,
  platform TEXT NOT NULL CHECK (platform IN ('instagram', 'facebook')),
  scheduled_for TIMESTAMPTZ NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  job_status TEXT NOT NULL DEFAULT 'queued'
    CHECK (job_status IN ('queued', 'processing', 'published', 'failed', 'cancelled')),
  attempts INTEGER NOT NULL DEFAULT 0,
  external_post_id TEXT,
  published_url TEXT,
  error_message TEXT,
  idempotency_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT publishing_jobs_idempotency_unique UNIQUE (idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_publishing_jobs_status_time ON public.publishing_jobs(job_status, scheduled_for ASC);

-- 14. social_comments & 15. social_enquiries
CREATE TABLE IF NOT EXISTS public.social_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  brand_id UUID NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  platform TEXT NOT NULL CHECK (platform IN ('instagram', 'facebook')),
  external_comment_id TEXT NOT NULL,
  external_post_id TEXT NOT NULL,
  author_username TEXT NOT NULL DEFAULT '',
  comment_text TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other'
    CHECK (category IN (
      'product_enquiry', 'price_enquiry', 'general_question',
      'positive_feedback', 'complaint', 'spam', 'other'
    )),
  suggested_reply TEXT NOT NULL DEFAULT '',
  reply_status TEXT NOT NULL DEFAULT 'pending' CHECK (reply_status IN ('pending', 'approved', 'sent', 'ignored')),
  commented_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT social_comments_external_unique UNIQUE (brand_id, platform, external_comment_id)
);

CREATE INDEX IF NOT EXISTS idx_social_comments_brand ON public.social_comments(brand_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.social_enquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  brand_id UUID NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  lead_id UUID REFERENCES public.leads(id) ON DELETE SET NULL,
  source_platform TEXT NOT NULL,
  source_post_ref TEXT NOT NULL DEFAULT '',
  author_handle TEXT NOT NULL DEFAULT '',
  enquiry_message TEXT NOT NULL,
  followup_status TEXT NOT NULL DEFAULT 'new',
  captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 16. social_reports
CREATE TABLE IF NOT EXISTS public.social_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  brand_id UUID NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  report_period TEXT NOT NULL,
  date_from DATE NOT NULL,
  date_to DATE NOT NULL,
  metrics_summary_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  ai_observations TEXT NOT NULL DEFAULT '',
  recommendations TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 17. automation_rules
CREATE TABLE IF NOT EXISTS public.automation_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  brand_id UUID NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  daily_analytics_sync BOOLEAN NOT NULL DEFAULT false,
  weekly_idea_generation BOOLEAN NOT NULL DEFAULT false,
  monthly_calendar_generation BOOLEAN NOT NULL DEFAULT false,
  draft_content_generation BOOLEAN NOT NULL DEFAULT false,
  approved_content_publishing BOOLEAN NOT NULL DEFAULT false,
  comment_reply_suggestions BOOLEAN NOT NULL DEFAULT false,
  lead_capture BOOLEAN NOT NULL DEFAULT false,
  weekly_reports BOOLEAN NOT NULL DEFAULT false,
  monthly_reports BOOLEAN NOT NULL DEFAULT false,
  global_paused BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT automation_rules_brand_unique UNIQUE (brand_id)
);

-- 18. api_usage_logs (Cost control)
CREATE TABLE IF NOT EXISTS public.api_usage_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  brand_id UUID REFERENCES public.brands(id) ON DELETE SET NULL,
  provider TEXT NOT NULL,
  operation TEXT NOT NULL,
  units INTEGER NOT NULL DEFAULT 1,
  estimated_cost_usd NUMERIC(10, 6) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_api_usage_owner_date ON public.api_usage_logs(owner_id, created_at DESC);

-- Extend existing automation_logs safely with optional brand_id
ALTER TABLE public.automation_logs
  ADD COLUMN IF NOT EXISTS brand_id UUID REFERENCES public.brands(id) ON DELETE SET NULL;

-- Enable RLS on all new tables
ALTER TABLE public.brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.brand_knowledge ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_account_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_media_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_ideas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_calendar ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reel_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reel_scenes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.publishing_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_enquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automation_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.api_usage_logs ENABLE ROW LEVEL SECURITY;

-- Owner-scoped RLS policies (social_account_credentials intentionally has NO client policy; backend service_role only)
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'brands', 'brand_knowledge', 'social_accounts', 'social_media_metrics',
    'social_posts', 'content_ideas', 'content_calendar', 'media_assets',
    'content_drafts', 'reel_projects', 'reel_scenes', 'publishing_jobs',
    'social_comments', 'social_enquiries', 'social_reports',
    'automation_rules', 'api_usage_logs'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "%s_owner_all" ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY "%s_owner_all" ON public.%I FOR ALL USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);',
      tbl, tbl
    );
  END LOOP;
END $$;

