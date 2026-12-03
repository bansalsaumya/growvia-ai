import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getUserSettings } from "@/lib/settings";
import { generateAIJson } from "@/lib/ai/provider";
import { z } from "zod";

const calendarResponseSchema = z.object({
  items: z.array(
    z.object({
      title: z.string(),
      topic: z.string(),
      format: z.enum(["post", "carousel", "reel", "story"]),
      platform: z.enum(["instagram", "facebook", "both"]),
      day_offset: z.number().int().min(0).max(30),
      notes: z.string(),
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
      .from("content_calendar")
      .select("*")
      .eq("owner_id", user.id)
      .eq("brand_id", brandId)
      .order("scheduled_date", { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ items: data ?? [] });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load calendar" },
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
    const { brandId } = body;
    if (!brandId) {
      return NextResponse.json({ error: "brandId is required" }, { status: 400 });
    }

    // Mode 1: Single calendar item creation
    if (body.mode === "single") {
      const { data: created, error } = await supabase
        .from("content_calendar")
        .insert({
          owner_id: user.id,
          brand_id: brandId,
          idea_id: body.idea_id || null,
          title: String(body.title || "Untitled Content"),
          topic: String(body.topic || ""),
          format: body.format || "post",
          platform: body.platform || "instagram",
          scheduled_date:
            body.scheduled_date || new Date().toISOString().slice(0, 10),
          scheduled_time: body.scheduled_time || "10:00",
          timezone: "Asia/Kolkata",
          status: body.status || "idea",
          notes: String(body.notes || ""),
        })
        .select()
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ items: [created] }, { status: 201 });
    }

    // Mode 2: Automatic 7 / 15 / 30-day calendar generation
    const days = [7, 15, 30].includes(Number(body.days)) ? Number(body.days) : 15;
    const postsCount = Math.max(0, Number(body.postsCount ?? 4));
    const reelsCount = Math.max(0, Number(body.reelsCount ?? 3));
    const carouselsCount = Math.max(0, Number(body.carouselsCount ?? 2));
    const totalItems = Math.min(30, Math.max(1, postsCount + reelsCount + carouselsCount));
    const publishingTime = String(body.publishingTime || "10:00");
    const startDateStr = String(
      body.startDate || new Date().toISOString().slice(0, 10)
    );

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
        systemPrompt: `You are an expert Social Media Calendar Planner for ${brand.business_name}.
Create a balanced ${days}-day content calendar with NO repeated topics.
Exact format mix requested: ${postsCount} posts, ${reelsCount} reels, ${carouselsCount} carousels (total ${totalItems} items).
Spread day_offset evenly from 0 to ${days - 1}.
Language preference: ${body.language || brand.content_language || "en"}.`,
        userPrompt: JSON.stringify({
          brand: {
            name: brand.business_name,
            products: body.productsToPromote?.length
              ? body.productsToPromote
              : brand.products_services,
            target_audience: brand.target_audience,
            objectives: body.objectives || brand.marketing_objectives,
            restricted_topics: brand.restricted_topics,
          },
          brand_brain: brainRes.data ?? null,
        }),
        temperature: 0.4,
        maxTokens: 2800,
      },
      calendarResponseSchema
    );

    const baseDate = new Date(`${startDateStr}T00:00:00Z`);
    const rows = aiRes.data.items.map((item) => {
      const d = new Date(baseDate);
      d.setUTCDate(d.getUTCDate() + item.day_offset);
      return {
        owner_id: user.id,
        brand_id: brandId,
        title: item.title,
        topic: item.topic,
        format: item.format,
        platform: item.platform,
        scheduled_date: d.toISOString().slice(0, 10),
        scheduled_time: publishingTime,
        timezone: "Asia/Kolkata",
        status: "draft" as const,
        notes: item.notes,
      };
    });

    const { data: inserted, error } = await supabase
      .from("content_calendar")
      .insert(rows)
      .select();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await supabase.from("api_usage_logs").insert({
      owner_id: user.id,
      brand_id: brandId,
      provider: aiRes.provider,
      operation: "ai_calendar_generation",
      units: rows.length,
      estimated_cost_usd: 0,
    });

    return NextResponse.json({ items: inserted ?? [] }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Calendar generation failed" },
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
      .from("content_calendar")
      .update(updates)
      .eq("id", id)
      .eq("owner_id", user.id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ item: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update item" },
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
      .from("content_calendar")
      .delete()
      .eq("id", id)
      .eq("owner_id", user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete item" },
      { status: 500 }
    );
  }
}
