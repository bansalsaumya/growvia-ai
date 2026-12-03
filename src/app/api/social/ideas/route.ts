import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getUserSettings } from "@/lib/settings";
import { generateAIJson } from "@/lib/ai/provider";
import { z } from "zod";

const ideasResponseSchema = z.object({
  ideas: z.array(
    z.object({
      category: z.string(),
      title: z.string(),
      hook: z.string(),
      objective: z.string(),
      target_audience: z.string(),
      recommended_format: z.enum(["post", "carousel", "reel", "story"]),
      visual_concept: z.string(),
      caption_suggestion: z.string(),
      cta: z.string(),
      reason: z.string(),
    })
  ),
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
      .from("content_ideas")
      .select("*")
      .eq("owner_id", user.id)
      .eq("brand_id", brandId)
      .order("created_at", { ascending: false })
      .limit(60);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ideas: data ?? [] });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load ideas" },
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

    const { brandId, category, count = 6, productFocus } = await req.json();
    if (!brandId) {
      return NextResponse.json({ error: "brandId is required" }, { status: 400 });
    }

    const [brandRes, brainRes, settings] = await Promise.all([
      supabase
        .from("brands")
        .select("*")
        .eq("id", brandId)
        .eq("owner_id", user.id)
        .single(),
      supabase
        .from("brand_knowledge")
        .select("*")
        .eq("owner_id", user.id)
        .eq("brand_id", brandId)
        .maybeSingle(),
      getUserSettings(user.id),
    ]);

    if (!brandRes.data) {
      return NextResponse.json({ error: "Brand not found" }, { status: 404 });
    }

    const brand = brandRes.data;
    const aiRes = await generateAIJson(
      {
        provider: settings.ai_provider,
        systemPrompt: `You are an expert Social Media Strategist generating personalized content ideas for ${brand.business_name}.
Rules:
1. Tailor every idea specifically to the brand's actual products, target customers, and marketing goals.
2. Respect restricted topics: ${brand.restricted_topics || "None"}.
3. Never invent certifications, lab tests, or guarantee virality/sales.
4. Generate ${Math.min(12, Math.max(1, Number(count)))} diverse ideas.`,
        userPrompt: JSON.stringify({
          brand: {
            business_name: brand.business_name,
            industry: brand.industry,
            products_services: brand.products_services,
            target_audience: brand.target_audience,
            tone_of_voice: brand.tone_of_voice,
            marketing_objectives: brand.marketing_objectives,
            content_preferences: brand.content_preferences,
          },
          brand_brain: brainRes.data ?? null,
          requested_category: category || "Mixed across categories",
          product_focus: productFocus || "All products",
        }),
        temperature: 0.5,
        maxTokens: 2400,
      },
      ideasResponseSchema
    );

    const rowsToInsert = aiRes.data.ideas.map((idea) => ({
      owner_id: user.id,
      brand_id: brandId,
      ...idea,
      status: "saved",
    }));

    const { data: inserted, error } = await supabase
      .from("content_ideas")
      .insert(rowsToInsert)
      .select();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await supabase.from("api_usage_logs").insert({
      owner_id: user.id,
      brand_id: brandId,
      provider: aiRes.provider,
      operation: "ai_idea_generation",
      units: rowsToInsert.length,
      estimated_cost_usd: 0,
    });

    return NextResponse.json({ ideas: inserted ?? [] }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Idea generation failed" },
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

    const { id, ...updates } = await req.json();
    if (!id) {
      return NextResponse.json({ error: "id is required" }, { status: 400 });
    }

    const { data, error } = await supabase
      .from("content_ideas")
      .update(updates)
      .eq("id", id)
      .eq("owner_id", user.id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ idea: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update idea" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const id = req.nextUrl.searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "id is required" }, { status: 400 });
    }

    const { error } = await supabase
      .from("content_ideas")
      .delete()
      .eq("id", id)
      .eq("owner_id", user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete idea" },
      { status: 500 }
    );
  }
}
