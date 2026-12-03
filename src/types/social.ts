export type SocialPlatform = "instagram" | "facebook";
export type LoginMethod = "instagram_login" | "facebook_login";
export type ConnectionStatus = "connected" | "expired" | "disconnected" | "error";

export interface Brand {
  id: string;
  owner_id: string;
  business_name: string;
  website_url: string | null;
  industry: string;
  description: string;
  products_services: string[];
  target_audience: string[];
  location: string;
  contact_number: string | null;
  email_address: string | null;
  instagram_handle: string | null;
  facebook_page_name: string | null;
  logo_url: string | null;
  primary_color: string;
  secondary_color: string;
  preferred_fonts: string;
  tone_of_voice: string;
  content_language: string;
  marketing_objectives: string;
  competitors: string[];
  content_preferences: string;
  restricted_topics: string;
  product_specifications: string;
  reference_assets_json: Array<{ label: string; url: string; type: string }>;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface BrandKnowledge {
  id: string;
  owner_id: string;
  brand_id: string;
  what_business_sells: string;
  who_buys: string;
  pain_points: string[];
  buying_motivations: string[];
  differentiators: string[];
  content_pillars: string[];
  brand_tone: string;
  visual_style: string;
  marketing_strategy: string;
  extracted_source_urls: string[];
  raw_website_summary: string;
  is_approved: boolean;
  last_analyzed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SocialAccount {
  id: string;
  owner_id: string;
  brand_id: string;
  platform: SocialPlatform;
  login_method: LoginMethod;
  account_id: string;
  account_name: string;
  username: string;
  account_type: string;
  profile_picture_url: string | null;
  followers_count: number | null;
  media_count: number | null;
  granted_scopes: string[];
  connection_status: ConnectionStatus;
  token_expires_at: string | null;
  last_synced_at: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface SocialMediaMetric {
  id: string;
  owner_id: string;
  brand_id: string;
  social_account_id: string;
  metric_date: string;
  followers_count: number | null;
  follower_delta: number | null;
  reach: number | null;
  views: number | null;
  engagement: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  profile_views: number | null;
  website_clicks: number | null;
}

export interface SocialPost {
  id: string;
  owner_id: string;
  brand_id: string;
  platform: SocialPlatform;
  external_post_id: string;
  media_type: string;
  media_product_type: string | null;
  caption: string;
  permalink: string | null;
  thumbnail_url: string | null;
  published_at: string | null;
  reach: number | null;
  views: number | null;
  likes: number | null;
  comments_count: number | null;
  shares: number | null;
  saves: number | null;
}

export interface ContentIdea {
  id: string;
  owner_id: string;
  brand_id: string;
  category: string;
  title: string;
  hook: string;
  objective: string;
  target_audience: string;
  recommended_format: string;
  visual_concept: string;
  caption_suggestion: string;
  cta: string;
  reason: string;
  status: "generated" | "saved" | "used" | "archived";
  created_at: string;
}

export type CalendarItemStatus =
  | "idea"
  | "draft"
  | "generating"
  | "ready_for_review"
  | "approved"
  | "scheduled"
  | "publishing"
  | "published"
  | "failed";

export interface ContentCalendarItem {
  id: string;
  owner_id: string;
  brand_id: string;
  idea_id: string | null;
  title: string;
  topic: string;
  format: "post" | "carousel" | "reel" | "story";
  platform: "instagram" | "facebook" | "both";
  scheduled_date: string;
  scheduled_time: string;
  timezone: string;
  status: CalendarItemStatus;
  notes: string;
  created_at: string;
}

export interface MediaAsset {
  id: string;
  owner_id: string;
  brand_id: string;
  asset_type:
    | "product_photo"
    | "factory_video"
    | "brand_logo"
    | "background_image"
    | "voiceover"
    | "generated_image"
    | "generated_reel"
    | "reference";
  folder: string;
  file_name: string;
  file_url: string;
  mime_type: string;
  file_size_bytes: number;
  tags: string[];
  notes: string;
  created_at: string;
}

export interface ContentDraft {
  id: string;
  owner_id: string;
  brand_id: string;
  calendar_item_id: string | null;
  platform: "instagram" | "facebook" | "both";
  format: "post" | "carousel" | "reel" | "story";
  title: string;
  caption: string;
  hashtags: string[];
  language: string;
  media_urls: string[];
  design_json: Record<string, unknown>;
  approval_status:
    | "draft"
    | "ready_for_review"
    | "approved"
    | "rejected"
    | "scheduled"
    | "published"
    | "failed";
  published_permalink: string | null;
  created_at: string;
  updated_at: string;
}

export interface SocialModuleStatus {
  metaConfigured: boolean;
  geminiConfigured: boolean;
  storageConfigured: boolean;
  encryptionConfigured: boolean;
  videoWorkerConfigured: boolean;
  externalVideoApiConfigured: boolean;
}

