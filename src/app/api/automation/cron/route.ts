import { NextRequest, NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { runFullPipelineForOwner } from "@/lib/automation/engine";

/**
 * Server-side scheduled cron endpoint (invoked by Vercel Cron, Supabase pg_cron, or external scheduler).
 * Runs independently without requiring the browser to be open.
 */
async function handleCron(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.get("authorization") || "";

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized cron trigger" }, { status: 401 });
  }

  try {
    const admin = createServiceRoleClient();
    const { data: enabledOwners, error } = await admin
      .from("settings")
      .select("owner_id, setting_value")
      .eq("setting_key", "daily_automation_enabled");

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const results: Array<{ owner_id: string; ok: boolean; detail: unknown }> = [];
    for (const row of enabledOwners ?? []) {
      if (row.setting_value !== true) continue;
      try {
        const summary = await runFullPipelineForOwner(row.owner_id, "cron");
        results.push({ owner_id: row.owner_id, ok: true, detail: summary });
      } catch (err) {
        results.push({
          owner_id: row.owner_id,
          ok: false,
          detail: err instanceof Error ? err.message : "Cron run failed",
        });
      }
    }

    return NextResponse.json({
      ok: true,
      executed_at: new Date().toISOString(),
      runs: results,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Cron execution error" },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  return handleCron(req);
}

export async function POST(req: NextRequest) {
  return handleCron(req);
}
