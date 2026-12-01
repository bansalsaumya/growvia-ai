import { NextResponse } from "next/server";
import { getIntegrationConfigStatus } from "@/lib/env";

export async function GET() {
  const status = getIntegrationConfigStatus();
  return NextResponse.json({
    ok: true,
    service: "growvia-ai",
    timestamp: new Date().toISOString(),
    configured: {
      supabase: status.supabase,
      ai: status.gemini || status.anthropic,
      googlePlaces: status.googlePlaces,
      googlePageSpeed: status.googlePageSpeed,
      searchApi: status.searchApi,
      googleOAuth: status.googleOAuth,
    },
  });
}

