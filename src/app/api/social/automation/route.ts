import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { publishDraftToMeta } from "@/lib/social/publisher";
import type { SocialPlatform } from "@/types/social";

export async function GET(req: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const brandId = req.nextUrl.searchParams.get("brandId");
    if (!brandId) {
      return NextResponse.json({ error: "brandId is required" }, { status: 400 });
    }

    const [rulesRes, logsRes, usageRes, mediaSizeRes] = await Promise.all([
      supabase
        .from("automation_rules")
        .select("*")
        .eq("owner_id", user.id)
        .eq("brand_id", brandId)
        .maybeSingle(),
      supabase
        .from("automation_logs")
        .select("*")
        .eq("owner_id", user.id)
        .eq("brand_id", brandId)
        .order("started_at", { ascending: false })
        .limit(20),
      supabase
        .from("api_usage_logs")
        .select("provider, operation, units, estimated_cost_usd, created_at")
        .eq("owner_id", user.id)
        .order("created_at", { ascending: false })
        .limit(100),
      supabase
        .from("media_assets")
        .select("file_size_bytes")
        .eq("owner_id", user.id)
        .eq("brand_id", brandId),
    ]);

    const usageRows = usageRes.data ?? [];
    const totalGeminiCalls = usageRows
      .filter((u) => u.provider === "gemini")
      .reduce((s, u) => s + (u.units ?? 1), 0);
    const totalEstimatedCost = usageRows.reduce(
      (s, u) => s + Number(u.estimated_cost_usd ?? 0),
      0
    );
    const storageBytes = (mediaSizeRes.data ?? []).reduce(
      (s, m) => s + Number(m.file_size_bytes ?? 0),
      0
    );

    return NextResponse.json({
      rules: rulesRes.data ?? {
        daily_analytics_sync: false,
        weekly_idea_generation: false,
        monthly_calendar_generation: false,
        draft_content_generation: false,
        approved_content_publishing: false,
        comment_reply_suggestions: false,
        lead_capture: false,
        weekly_reports: false,
        monthly_reports: false,
        global_paused: false,
      },
      logs: logsRes.data ?? [],
      costSummary: {
        geminiOperations: totalGeminiCalls,
        storageMb: Number((storageBytes / (1024 * 1024)).toFixed(2)),
        estimatedCostUsd: Number(totalEstimatedCost.toFixed(4)),
        configuredProviders: {
          gemini: Boolean(process.env.GEMINI_API_KEY),
          meta: Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET),
          imageGeneration: Boolean(process.env.IMAGE_GENERATION_API_KEY),
          videoGeneration: Boolean(process.env.VIDEO_GENERATION_API_KEY),
          videoWorker: Boolean(process.env.VIDEO_WORKER_URL),
        },
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load automation" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { brandId, ...rules } = await req.json();
    if (!brandId) {
      return NextResponse.json({ error: "brandId is required" }, { status: 400 });
    }

    const { data, error } = await supabase
      .from("automation_rules")
      .upsert(
        {
          owner_id: user.id,
          brand_id: brandId,
          daily_analytics_sync: Boolean(rules.daily_analytics_sync),
          weekly_idea_generation: Boolean(rules.weekly_idea_generation),
          monthly_calendar_generation: Boolean(rules.monthly_calendar_generation),
          draft_content_generation: Boolean(rules.draft_content_generation),
          approved_content_publishing: Boolean(rules.approved_content_publishing),
          comment_reply_suggestions: Boolean(rules.comment_reply_suggestions),
          lead_capture: Boolean(rules.lead_capture),
          weekly_reports: Boolean(rules.weekly_reports),
          monthly_reports: Boolean(rules.monthly_reports),
          global_paused: Boolean(rules.global_paused),
        },
        { onConflict: "brand_id" }
      )
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ rules: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save rules" },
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

    const { brandId } = await req.json();
    if (!brandId) {
      return NextResponse.json({ error: "brandId is required" }, { status: 400 });
    }

    const { data: rules } = await supabase
      .from("automation_rules")
      .select("*")
      .eq("owner_id", user.id)
      .eq("brand_id", brandId)
      .maybeSingle();

    if (rules?.global_paused) {
      return NextResponse.json(
        { error: "All automations are paused for this brand." },
        { status: 400 }
      );
    }

    const { data: logRow } = await supabase
      .from("automation_logs")
      .insert({
        owner_id: user.id,
        brand_id: brandId,
        workflow_name: "Social Media Automation Run",
        agent_name: "social_automation",
        execution_status: "running",
        input_summary: { brandId },
      })
      .select("id")
      .single();

    let publishedJobs = 0;
    const errors: string[] = [];

    // Process due approved publishing jobs only if approved_content_publishing is enabled
    if (rules?.approved_content_publishing) {
      const nowIso = new Date().toISOString();
      const { data: dueJobs } = await supabase
        .from("publishing_jobs")
        .select("*, content_drafts(*)")
        .eq("owner_id", user.id)
        .eq("brand_id", brandId)
        .eq("job_status", "queued")
        .lte("scheduled_for", nowIso)
        .limit(5);

      for (const job of dueJobs ?? []) {
        if (!job.content_drafts) continue;
        try {
          const res = await publishDraftToMeta({
            ownerId: user.id,
            brandId,
            draft: job.content_drafts,
            platform: job.platform as SocialPlatform,
          });
          await supabase
            .from("publishing_jobs")
            .update({
              job_status: "published",
              external_post_id: res.externalPostId,
              published_url: res.publishedUrl,
              attempts: (job.attempts || 0) + 1,
            })
            .eq("id", job.id);
          publishedJobs++;
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Job failed";
          errors.push(msg);
          await supabase
            .from("publishing_jobs")
            .update({
              job_status: "failed",
              error_message: msg,
              attempts: (job.attempts || 0) + 1,
            })
            .eq("id", job.id);
        }
      }
    }

    if (logRow?.id) {
      await supabase
        .from("automation_logs")
        .update({
          execution_status: "completed",
          output_summary: { publishedJobs, errors },
          completed_at: new Date().toISOString(),
        })
        .eq("id", logRow.id);
    }

    return NextResponse.json({ ok: true, publishedJobs, errors });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Automation run failed" },
      { status: 500 }
    );
  }
}
