import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getUserSettings } from "@/lib/settings";
import { generateAIJson } from "@/lib/ai/provider";
import { z } from "zod";

const captionsSchema = z.object({
  variations: z.array(
    z.object({
      style: z.string(),
      caption: z.string(),
      hashtags: z.array(z.string()),
    })
  ),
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

    const {
      brandId,
      topic,
      platform = "instagram",
      language = "en",
      productName = "",
    } = await req.json();

    if (!brandId || !topic) {
      return NextResponse.json(
        { error: "brandId and topic are required" },
        { status: 400 }
      );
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
    const langLabel =
      language === "hi"
        ? "Hindi (Devanagari)"
        : language === "hinglish"
          ? "Hinglish (natural Hindi+English in Roman script)"
          : language === "gu"
            ? "Gujarati"
            : "English";

    const aiRes = await generateAIJson(
      {
        provider: settings.ai_provider,
        systemPrompt: `You are an expert Social Media Copywriter for ${brand.business_name}.
Generate 3 distinct caption variations for ${platform} in ${langLabel}.
Each variation MUST include:
1. Strong opening hook
2. Clear product/topic explanation & relevant benefits
3. Business-focused CTA with verified contact info (${brand.contact_number || "DM us"} / ${brand.website_url || ""})
4. 6-10 relevant, non-spammy hashtags (no keyword stuffing).
Never make misleading claims or promise guaranteed virality.`,
        userPrompt: JSON.stringify({
          topic,
          product_focus: productName,
          brand_tone: brand.tone_of_voice,
          products: brand.products_services,
          target_audience: brand.target_audience,
          brand_brain: brainRes.data ?? null,
        }),
        temperature: 0.5,
        maxTokens: 1600,
      },
      captionsSchema
    );

    await supabase.from("api_usage_logs").insert({
      owner_id: user.id,
      brand_id: brandId,
      provider: aiRes.provider,
      operation: "ai_caption_generation",
      units: 3,
      estimated_cost_usd: 0,
    });

    return NextResponse.json({
      variations: aiRes.data.variations,
      language,
      model: aiRes.model,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Caption generation failed" },
      { status: 500 }
    );
  }
}
