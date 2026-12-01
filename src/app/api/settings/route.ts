import { NextResponse } from "next/server";
import { createClient, createServiceRoleClient } from "@/lib/supabase/server";
import { getIntegrationConfigStatus } from "@/lib/env";
import { getUserSettings, saveUserSettings } from "@/lib/settings";
import { z } from "zod";

const updateSettingsSchema = z.object({
  full_name: z.string().min(1).max(120).optional(),
  ai_provider: z.enum(["gemini", "anthropic"]).optional(),
  daily_send_limit: z.number().int().min(1).max(200).optional(),
  max_followups_per_lead: z.number().int().min(0).max(10).optional(),
  auto_send_enabled: z.boolean().optional(),
  daily_automation_enabled: z.boolean().optional(),
  daily_automation_time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  default_language: z.enum(["en", "hi"]).optional(),
  default_tone: z
    .enum(["professional", "friendly", "short_direct", "international"])
    .optional(),
  automation_country: z.string().min(1).max(80).optional(),
  automation_city: z.string().max(80).optional(),
  automation_industries: z.array(z.string()).optional(),
  automation_lead_limit: z.number().int().min(1).max(50).optional(),
  automation_min_score: z.number().int().min(0).max(100).optional(),
});

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("id, full_name, email, created_at")
      .eq("id", user.id)
      .single();

    const settings = await getUserSettings(user.id);
    const integrations = getIntegrationConfigStatus();

    let googleConnection: {
      connected: boolean;
      email: string | null;
      scopes: string[];
    } = { connected: false, email: null, scopes: [] };

    if (integrations.supabaseAdmin) {
      try {
        const admin = createServiceRoleClient();
        const { data: tokenRow } = await admin
          .from("google_oauth_tokens")
          .select("google_email, access_token, refresh_token, scope")
          .eq("owner_id", user.id)
          .single();

        if (tokenRow && (tokenRow.refresh_token || tokenRow.access_token)) {
          googleConnection = {
            connected: true,
            email: tokenRow.google_email,
            scopes: tokenRow.scope ? tokenRow.scope.split(" ") : [],
          };
        }
      } catch {
        // Table may not exist yet before migration
      }
    }

    return NextResponse.json({
      profile: profile ?? {
        id: user.id,
        full_name: "Saumya Bansal",
        email: user.email ?? "",
      },
      settings,
      integrations,
      googleConnection,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load settings" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = updateSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid settings payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { full_name, ...rest } = parsed.data;
    if (full_name) {
      await supabase
        .from("profiles")
        .update({ full_name })
        .eq("id", user.id);
    }

    const updated = await saveUserSettings(user.id, rest);
    return NextResponse.json({ settings: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save settings" },
      { status: 500 }
    );
  }
}

