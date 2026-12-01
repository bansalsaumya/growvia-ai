import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getUserSettings, saveUserSettings } from "@/lib/settings";
import { runFullPipelineForOwner } from "@/lib/automation/engine";
import { z } from "zod";

const automationActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("run_now") }),
  z.object({
    action: z.literal("toggle_daily"),
    enabled: z.boolean(),
    time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    country: z.string().optional(),
    city: z.string().optional(),
    lead_limit: z.number().int().min(1).max(30).optional(),
  }),
  z.object({
    action: z.literal("cancel_running"),
    log_id: z.string().uuid(),
  }),
  z.object({
    action: z.literal("retry_failed"),
    log_id: z.string().uuid(),
  }),
]);

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [settings, logsRes, followupsRes] = await Promise.all([
      getUserSettings(user.id),
      supabase
        .from("automation_logs")
        .select("*")
        .eq("owner_id", user.id)
        .order("started_at", { ascending: false })
        .limit(40),
      supabase
        .from("followups")
        .select("*, leads(business_name, lead_status, email)")
        .eq("owner_id", user.id)
        .eq("followup_status", "pending")
        .order("followup_date", { ascending: true })
        .limit(20),
    ]);

    return NextResponse.json({
      settings,
      logs: logsRes.data ?? [],
      followups: followupsRes.data ?? [],
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load automation" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = automationActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid automation action", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;

    if (data.action === "toggle_daily") {
      const updated = await saveUserSettings(user.id, {
        daily_automation_enabled: data.enabled,
        ...(data.time ? { daily_automation_time: data.time } : {}),
        ...(data.country ? { automation_country: data.country } : {}),
        ...(data.city !== undefined ? { automation_city: data.city } : {}),
        ...(data.lead_limit ? { automation_lead_limit: data.lead_limit } : {}),
      });
      return NextResponse.json({ settings: updated });
    }

    if (data.action === "cancel_running") {
      await supabase
        .from("automation_logs")
        .update({
          execution_status: "cancelled",
          completed_at: new Date().toISOString(),
        })
        .eq("id", data.log_id)
        .eq("owner_id", user.id)
        .eq("execution_status", "running");

      return NextResponse.json({ ok: true });
    }

    if (data.action === "run_now" || data.action === "retry_failed") {
      const summary = await runFullPipelineForOwner(
        user.id,
        data.action === "retry_failed" ? "retry" : "manual"
      );
      return NextResponse.json({ ok: true, summary });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Automation action failed" },
      { status: 400 }
    );
  }
}

