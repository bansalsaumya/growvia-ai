import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getUserSettings } from "@/lib/settings";
import { generateAIJson } from "@/lib/ai/provider";
import { z } from "zod";

const auditSchema = z.object({
  measured_summary: z.string(),
  highest_performing_posts: z.array(z.string()),
  highest_performing_reels: z.array(z.string()),
  best_performing_topics: z.array(z.string()),
  engagement_patterns: z.array(z.string()),
  weak_performing_content: z.array(z.string()),
  caption_effectiveness: z.string(),
  content_consistency: z.string(),
  content_gaps: z.array(z.string()),
  recommendations: z.array(z.string()),
});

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

    const [brandRes, postsRes, metricsRes, settings] = await Promise.all([
      supabase
        .from("brands")
        .select("*")
        .eq("id", brandId)
        .eq("owner_id", user.id)
        .single(),
      supabase
        .from("social_posts")
        .select("*")
        .eq("owner_id", user.id)
        .eq("brand_id", brandId)
        .order("published_at", { ascending: false })
        .limit(30),
      supabase
        .from("social_media_metrics")
        .select("*")
        .eq("owner_id", user.id)
        .eq("brand_id", brandId)
        .order("metric_date", { ascending: false })
        .limit(30),
      getUserSettings(user.id),
    ]);

    if (!brandRes.data) {
      return NextResponse.json({ error: "Brand not found" }, { status: 404 });
    }

    const posts = postsRes.data ?? [];
    if (posts.length === 0) {
      return NextResponse.json(
        {
          error:
            "No synced Instagram posts found for this brand. Connect an Instagram account and sync analytics before running the AI Account Auditor.",
        },
        { status: 400 }
      );
    }

    const compactPosts = posts.map((p) => ({
      id: p.external_post_id,
      type: p.media_product_type || p.media_type,
      published_at: p.published_at,
      caption_preview: (p.caption || "").slice(0, 180),
      likes: p.likes,
      comments: p.comments_count,
      reach: p.reach,
      views: p.views,
      saves: p.saves,
      shares: p.shares,
    }));

    const aiRes = await generateAIJson(
      {
        provider: settings.ai_provider,
        systemPrompt: `You are an expert Instagram Account Auditor for ${brandRes.data.business_name}.
Analyze ONLY the measured historical posts and metrics provided.
Rules:
1. Link every finding to actual post metrics/captions provided.
2. Clearly distinguish measured performance from AI recommendations.
3. NEVER claim or guarantee that any topic will guarantee views, followers, or sales.
4. Output valid JSON matching the requested schema.`,
        userPrompt: JSON.stringify({
          brand: {
            name: brandRes.data.business_name,
            industry: brandRes.data.industry,
            products: brandRes.data.products_services,
            goal: brandRes.data.marketing_objectives,
          },
          recent_metrics: metricsRes.data ?? [],
          posts: compactPosts,
        }),
        temperature: 0.3,
        maxTokens: 1600,
      },
      auditSchema
    );

    await supabase.from("api_usage_logs").insert({
      owner_id: user.id,
      brand_id: brandId,
      provider: aiRes.provider,
      operation: "ai_instagram_account_audit",
      units: 1,
      estimated_cost_usd: 0,
    });

    return NextResponse.json({
      audit: aiRes.data,
      model: aiRes.model,
      postsAnalyzed: posts.length,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Account audit failed" },
      { status: 500 }
    );
  }
}
