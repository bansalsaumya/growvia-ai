import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceRoleClient } from "@/lib/supabase/server";
import { getUserSettings } from "@/lib/settings";
import { generateAIJson } from "@/lib/ai/provider";
import {
  fetchReferenceFromUrl,
  generateImage,
  getImageProviderStatus,
  ImageGenError,
  type ImageAspect,
  type ImageProviderName,
  type ReferenceImage,
} from "@/lib/social/image-gen";
import {
  buildBrandAwareImagePrompt,
  type DesignStyle,
} from "@/lib/social/image-prompt";
import { z } from "zod";

const BUCKET_NAME = "social-media";

const carouselPlanSchema = z.object({
  visual_theme: z.string(),
  caption: z.string(),
  hashtags: z.array(z.string()),
  slides: z.array(
    z.object({
      slide_number: z.number().int().min(1),
      headline: z.string(),
      visual_prompt: z.string(),
      layout_note: z.string(),
    })
  ),
});

async function saveGeneratedImageToStorage(params: {
  ownerId: string;
  brandId: string;
  base64: string;
  mimeType: string;
  fileName: string;
  notes: string;
  tags: string[];
}) {
  const admin = createServiceRoleClient();
  const { data: buckets } = await admin.storage.listBuckets();
  if (!(buckets ?? []).some((b) => b.name === BUCKET_NAME)) {
    await admin.storage.createBucket(BUCKET_NAME, {
      public: true,
      fileSizeLimit: 25 * 1024 * 1024,
    });
  }

  const ext = params.mimeType.split("/")[1] || "png";
  const safeName = `${params.fileName.replace(/[^a-zA-Z0-9._-]/g, "_")}.${ext}`;
  const objectPath = `${params.ownerId}/${params.brandId}/ai-${Date.now()}-${safeName}`;
  const buffer = Buffer.from(params.base64, "base64");

  const { error: upErr } = await admin.storage
    .from(BUCKET_NAME)
    .upload(objectPath, buffer, {
      contentType: params.mimeType,
      upsert: false,
    });

  if (upErr) {
    throw new Error(`Storage upload failed: ${upErr.message}`);
  }

  const { data: publicUrlData } = admin.storage
    .from(BUCKET_NAME)
    .getPublicUrl(objectPath);

  const { data: asset, error: dbErr } = await admin
    .from("media_assets")
    .insert({
      owner_id: params.ownerId,
      brand_id: params.brandId,
      asset_type: "generated_image",
      folder: "AI Image Studio",
      file_name: safeName,
      file_url: publicUrlData.publicUrl,
      mime_type: params.mimeType,
      file_size_bytes: buffer.byteLength,
      tags: params.tags,
      notes: params.notes.slice(0, 500),
    })
    .select()
    .single();

  if (dbErr) {
    throw new Error(`Media record failed: ${dbErr.message}`);
  }

  return asset;
}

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
    const status = getImageProviderStatus();

    if (!brandId) {
      return NextResponse.json({ status, history: [] });
    }

    const { data: history } = await supabase
      .from("media_assets")
      .select("*")
      .eq("owner_id", user.id)
      .eq("brand_id", brandId)
      .eq("asset_type", "generated_image")
      .order("created_at", { ascending: false })
      .limit(24);

    return NextResponse.json({ status, history: history ?? [] });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load status" },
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
    const {
      brandId,
      mode = "single", // "single" | "edit" | "carousel"
      provider = "gemini",
      prompt = "",
      editInstruction = "",
      sourceImageUrl = "",
      aspect = "1:1",
      style = "premium",
      includeLogo = true,
      includeWebsite = true,
      includeContact = true,
      customInstructions = "",
      referenceUrls = [],
      referenceBase64s = [],
      slideCount = 4,
    } = body;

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
    const knowledge = brainRes.data ?? null;
    const selectedProvider: ImageProviderName =
      provider === "openai"
        ? "openai"
        : provider === "cloudflare"
          ? "cloudflare"
          : provider === "huggingface"
            ? "huggingface"
            : "gemini";
    const selectedAspect: ImageAspect = ["1:1", "4:5", "9:16", "16:9"].includes(
      aspect
    )
      ? aspect
      : "1:1";
    const selectedStyle: DesignStyle = [
      "premium",
      "minimal",
      "pastel",
      "corporate",
      "industrial",
      "realistic",
    ].includes(style)
      ? style
      : "premium";

    // Gather reference images
    const references: ReferenceImage[] = [];
    if (mode === "edit" && sourceImageUrl) {
      references.push(await fetchReferenceFromUrl(sourceImageUrl));
    }
    if (Array.isArray(referenceUrls)) {
      for (const u of referenceUrls.slice(0, 3)) {
        if (typeof u === "string" && u) {
          references.push(await fetchReferenceFromUrl(u));
        }
      }
    }
    if (Array.isArray(referenceBase64s)) {
      for (const r of referenceBase64s.slice(0, 3)) {
        if (r?.base64 && r?.mimeType) {
          references.push({ mimeType: r.mimeType, base64: r.base64 });
        }
      }
    }

    const statusInfo = getImageProviderStatus();
    const costPerImage = statusInfo.costPerImageUsd ?? 0;

    // Mode: Automatic Carousel Generation (3-10 slides)
    if (mode === "carousel") {
      const clampedSlides = Math.min(10, Math.max(3, Number(slideCount) || 4));
      if (!prompt.trim()) {
        return NextResponse.json(
          { error: "Topic prompt is required for carousel generation." },
          { status: 400 }
        );
      }

      const planRes = await generateAIJson(
        {
          provider: settings.ai_provider,
          systemPrompt: `Plan a ${clampedSlides}-slide Instagram Carousel for "${brand.business_name}".
Each slide must have a distinct layout_note and visual_prompt while sharing one consistent visual_theme.
Never invent technical specifications or unverified claims.`,
          userPrompt: JSON.stringify({
            topic: prompt,
            style: selectedStyle,
            brand: {
              name: brand.business_name,
              industry: brand.industry,
              products: brand.products_services,
              primary_color: brand.primary_color,
              secondary_color: brand.secondary_color,
            },
            knowledge,
          }),
          temperature: 0.4,
          maxTokens: 2000,
        },
        carouselPlanSchema
      );

      const assets = [];
      for (const slide of planRes.data.slides.slice(0, clampedSlides)) {
        const slidePrompt = buildBrandAwareImagePrompt({
          brand,
          knowledge,
          userPrompt: `Carousel Slide ${slide.slide_number}/${clampedSlides}. Consistent theme: ${planRes.data.visual_theme}. Slide headline: "${slide.headline}". Visual composition: ${slide.visual_prompt}. Layout: ${slide.layout_note}.`,
          style: selectedStyle,
          includeLogo: includeLogo && slide.slide_number === 1,
          includeWebsite: includeWebsite && slide.slide_number === clampedSlides,
          includeContact: includeContact && slide.slide_number === clampedSlides,
          customInstructions,
          hasReferences: references.length > 0,
        });

        const generated = await generateImage({
          provider: selectedProvider,
          prompt: slidePrompt,
          aspect: selectedAspect,
          references,
        });

        const savedAsset = await saveGeneratedImageToStorage({
          ownerId: user.id,
          brandId,
          base64: generated.base64,
          mimeType: generated.mimeType,
          fileName: `carousel-slide-${slide.slide_number}`,
          notes: `${slide.headline} | ${generated.provider}:${generated.model}`,
          tags: ["ai-carousel", selectedStyle, `slide-${slide.slide_number}`],
        });
        assets.push(savedAsset);
      }

      await supabase.from("api_usage_logs").insert({
        owner_id: user.id,
        brand_id: brandId,
        provider: selectedProvider,
        operation: "ai_carousel_image_generation",
        units: assets.length,
        estimated_cost_usd: costPerImage * assets.length,
      });

      return NextResponse.json({
        assets,
        caption: planRes.data.caption,
        hashtags: planRes.data.hashtags,
        provider: selectedProvider,
      });
    }

    // Mode: Single Post or Edit with AI
    if (mode === "edit" && !editInstruction.trim()) {
      return NextResponse.json(
        { error: "Edit instruction is required." },
        { status: 400 }
      );
    }
    if (mode !== "edit" && !prompt.trim()) {
      return NextResponse.json(
        { error: "Prompt is required to generate an image." },
        { status: 400 }
      );
    }

    const finalPrompt = buildBrandAwareImagePrompt({
      brand,
      knowledge,
      userPrompt: prompt,
      style: selectedStyle,
      includeLogo,
      includeWebsite,
      includeContact,
      customInstructions,
      hasReferences: references.length > 0,
      editInstruction: mode === "edit" ? editInstruction : undefined,
    });

    const generated = await generateImage({
      provider: selectedProvider,
      prompt: finalPrompt,
      aspect: selectedAspect,
      references,
    });

    const savedAsset = await saveGeneratedImageToStorage({
      ownerId: user.id,
      brandId,
      base64: generated.base64,
      mimeType: generated.mimeType,
      fileName: mode === "edit" ? "ai-edited-post" : "ai-post",
      notes: `${mode === "edit" ? editInstruction : prompt} | ${generated.provider}:${generated.model}`,
      tags: ["ai-studio", selectedStyle, selectedAspect],
    });

    await supabase.from("api_usage_logs").insert({
      owner_id: user.id,
      brand_id: brandId,
      provider: generated.provider,
      operation: mode === "edit" ? "ai_image_edit" : "ai_image_generation",
      units: 1,
      estimated_cost_usd: costPerImage,
    });

    return NextResponse.json({
      assets: [savedAsset],
      provider: generated.provider,
      model: generated.model,
      modelNote: generated.modelNote,
    });
  } catch (err) {
    if (err instanceof ImageGenError) {
      return NextResponse.json(
        {
          error: err.message,
          code: err.code,
          provider: err.provider,
        },
        { status: err.httpStatus }
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Image generation failed" },
      { status: 500 }
    );
  }
}

