import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getUserSettings } from "@/lib/settings";
import { generateAIJson } from "@/lib/ai/provider";
import { z } from "zod";

const reportAiSchema = z.object({
  ai_observations: z.string(),
  recommendations: z.array(z.string()),
});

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

    const { data, error } = await supabase
      .from("social_reports")
      .select("*")
      .eq("owner_id", user.id)
      .eq("brand_id", brandId)
      .order("created_at", { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ reports: data ?? [] });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load reports" },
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

    const { brandId, dateFrom, dateTo, reportPeriod = "Monthly" } =
      await req.json();
    if (!brandId) {
      return NextResponse.json({ error: "brandId is required" }, { status: 400 });
    }

    const now = new Date();
    const fromStr =
      dateFrom ||
      new Date(now.getTime() - 30 * 86400000).toISOString().slice(0, 10);
    const toStr = dateTo || now.toISOString().slice(0, 10);

    const [brandRes, metricsRes, postsRes, enquiriesRes, settings] =
      await Promise.all([
        supabase
          .from("brands")
          .select("*")
          .eq("id", brandId)
          .eq("owner_id", user.id)
          .single(),
        supabase
          .from("social_media_metrics")
          .select("*")
          .eq("owner_id", user.id)
          .eq("brand_id", brandId)
          .gte("metric_date", fromStr)
          .lte("metric_date", toStr),
        supabase
          .from("social_posts")
          .select("*")
          .eq("owner_id", user.id)
          .eq("brand_id", brandId)
          .order("likes", { ascending: false })
          .limit(20),
        supabase
          .from("social_enquiries")
          .select("id")
          .eq("owner_id", user.id)
          .eq("brand_id", brandId),
        getUserSettings(user.id),
      ]);

    if (!brandRes.data) {
      return NextResponse.json({ error: "Brand not found" }, { status: 404 });
    }

    const posts = postsRes.data ?? [];
    const metrics = metricsRes.data ?? [];
    const totalReach = metrics.reduce((s, m) => s + (m.reach ?? 0), 0);
    const totalEngagement = posts.reduce(
      (s, p) =>
        s + (p.likes ?? 0) + (p.comments_count ?? 0) + (p.shares ?? 0) + (p.saves ?? 0),
      0
    );

    const summaryJson = {
      postsCount: posts.length,
      totalReach: metrics.length > 0 ? totalReach : null,
      totalEngagement,
      enquiriesCount: enquiriesRes.data?.length ?? 0,
      topPostCaptions: posts.slice(0, 3).map((p) => (p.caption || "").slice(0, 100)),
    };

    const aiRes = await generateAIJson(
      {
        provider: settings.ai_provider,
        systemPrompt: `Generate an honest Social Media Performance Report summary for ${brandRes.data.business_name}.
Never fabricate results or guarantee future performance. If no Meta posts are synced yet, state clearly that synced metrics are not yet available and provide strategy recommendations based on the brand profile.`,
        userPrompt: JSON.stringify({
          period: `${fromStr} to ${toStr}`,
          measured_summary: summaryJson,
          brand_goals: brandRes.data.marketing_objectives,
        }),
        temperature: 0.3,
        maxTokens: 900,
      },
      reportAiSchema
    );

    const { data: saved, error } = await supabase
      .from("social_reports")
      .insert({
        owner_id: user.id,
        brand_id: brandId,
        report_period: reportPeriod,
        date_from: fromStr,
        date_to: toStr,
        metrics_summary_json: summaryJson,
        ai_observations: aiRes.data.ai_observations,
        recommendations: aiRes.data.recommendations,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await supabase.from("api_usage_logs").insert({
      owner_id: user.id,
      brand_id: brandId,
      provider: aiRes.provider,
      operation: "ai_social_report",
      units: 1,
      estimated_cost_usd: 0,
    });

    return NextResponse.json({ report: saved }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Report generation failed" },
      { status: 500 }
    );
  }
}
