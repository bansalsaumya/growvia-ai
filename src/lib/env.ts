export interface IntegrationConfigStatus {
  supabase: boolean;
  supabaseAdmin: boolean;
  gemini: boolean;
  anthropic: boolean;
  googlePlaces: boolean;
  googlePageSpeed: boolean;
  searchApi: boolean;
  searchProvider: string;
  googleOAuth: boolean;
  cronSecret: boolean;
}

/**
 * Checks whether required server-side environment variables are present.
 * Never returns or exposes secret values.
 */
export function getIntegrationConfigStatus(): IntegrationConfigStatus {
  return {
    supabase: Boolean(
      process.env.NEXT_PUBLIC_SUPABASE_URL &&
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    ),
    supabaseAdmin: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
    gemini: Boolean(process.env.GEMINI_API_KEY),
    anthropic: Boolean(process.env.ANTHROPIC_API_KEY),
    googlePlaces: Boolean(process.env.GOOGLE_PLACES_API_KEY),
    googlePageSpeed: Boolean(process.env.GOOGLE_PAGESPEED_API_KEY),
    searchApi: Boolean(process.env.SEARCH_API_KEY),
    searchProvider: process.env.SEARCH_API_PROVIDER || "not_configured",
    googleOAuth: Boolean(
      process.env.GOOGLE_CLIENT_ID &&
        process.env.GOOGLE_CLIENT_SECRET &&
        process.env.GOOGLE_REDIRECT_URI
    ),
    cronSecret: Boolean(process.env.CRON_SECRET),
  };
}

