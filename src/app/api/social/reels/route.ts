import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getUserSettings } from "@/lib/settings";
import { generateAIJson } from "@/lib/ai/provider";
import { z } from "zod";

const reelScriptSchema = z.object({
  hook: z.string(),
  full_script: z.string(),
  voiceover_script: z.string(),
  cta: z.string(),
  caption: z.string(),
  hashtags: z.array(z.string()),
  external_prompt: z.string(),
  scenes: z.array(
    z.object({
      scene_order: z.number().int().min(1),
      duration_seconds: z.number().int().min(2).max(20),
      visual_instruction: z.string(),
      on_screen_text: z.string(),
      voiceover_line: z.string(),
      transition_type: z.string(),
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

    const { data: projects, error } = await supabase
      .from("reel_projects")
      .select("*, reel_scenes(*)")
      .eq("owner_id", user.id)
      .eq("brand_id", brandId)
      .order("created_at", { ascending: false })
      .limit(20);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ projects: projects ?? [] });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load reels" },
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

    const {
      brandId,
      topic,
      productName = "",
      objective = "Generate B2B enquiries",
      durationSeconds = 30,
      language = "en",
      visualStyle = "Realistic industrial visuals, clean minimal overlay",
      renderMode = "local_builder",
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
    const aiRes = await generateAIJson(
      {
        provider: settings.ai_provider,
        systemPrompt: `You are an expert Vertical Reel Producer for ${brand.business_name}.
Create a ${durationSeconds}-second 9:16 Instagram Reel plan in language "${language}".
Include:
- Opening hook (first 3 seconds)
- Scene-by-scene storyboard totaling ~${durationSeconds} seconds
- Visual instructions, concise on-screen text, voiceover script, transitions
- Business CTA (${brand.contact_number || "DM for quote"})
- Caption + relevant hashtags
- external_prompt: a detailed ready-to-paste prompt for external video tools like Google Flow (do NOT claim Google Flow has an automation API).`,
        userPrompt: JSON.stringify({
          topic,
          product: productName,
          objective,
          visualStyle,
          brand: {
            name: brand.business_name,
            industry: brand.industry,
            products: brand.products_services,
            restricted_topics: brand.restricted_topics,
          },
          brand_brain: brainRes.data ?? null,
        }),
        temperature: 0.45,
        maxTokens: 2400,
      },
      reelScriptSchema
    );

    const { data: project, error: projErr } = await supabase
      .from("reel_projects")
      .insert({
        owner_id: user.id,
        brand_id: brandId,
        title: topic,
        product_name: productName,
        objective,
        duration_seconds: Number(durationSeconds),
        language,
        visual_style: visualStyle,
        render_mode: renderMode,
        hook: aiRes.data.hook,
        full_script: aiRes.data.full_script,
        voiceover_script: aiRes.data.voiceover_script,
        cta: aiRes.data.cta,
        caption: aiRes.data.caption,
        hashtags: aiRes.data.hashtags,
        external_prompt: aiRes.data.external_prompt,
        render_status: "draft",
      })
      .select()
      .single();

    if (projErr || !project) {
      return NextResponse.json(
        { error: projErr?.message || "Failed to save reel project" },
        { status: 500 }
      );
    }

    const scenesToInsert = aiRes.data.scenes.map((s) => ({
      owner_id: user.id,
      reel_project_id: project.id,
      ...s,
    }));

    const { data: savedScenes } = await supabase
      .from("reel_scenes")
      .insert(scenesToInsert)
      .select();

    await supabase.from("api_usage_logs").insert({
      owner_id: user.id,
      brand_id: brandId,
      provider: aiRes.provider,
      operation: "ai_reel_script_storyboard",
      units: 1,
      estimated_cost_usd: 0,
    });

    return NextResponse.json(
      { project: { ...project, reel_scenes: savedScenes ?? [] } },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Reel generation failed" },
      { status: 500 }
    );
  }
}
