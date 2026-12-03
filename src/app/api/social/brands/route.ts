import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { AAROHI_STARTER_BRAND } from "@/lib/social/starter-brand";
import { z } from "zod";

const brandSchema = z.object({
  business_name: z.string().min(1, "Business name is required").max(200),
  website_url: z.string().optional().nullable(),
  industry: z.string().optional().default(""),
  description: z.string().optional().default(""),
  products_services: z.array(z.string()).optional().default([]),
  target_audience: z.array(z.string()).optional().default([]),
  location: z.string().optional().default(""),
  contact_number: z.string().optional().nullable(),
  email_address: z.string().optional().nullable(),
  instagram_handle: z.string().optional().nullable(),
  facebook_page_name: z.string().optional().nullable(),
  logo_url: z.string().optional().nullable(),
  primary_color: z.string().optional().default("#1E3A5F"),
  secondary_color: z.string().optional().default("#3B82F6"),
  preferred_fonts: z.string().optional().default("Inter, sans-serif"),
  tone_of_voice: z.string().optional().default("Professional"),
  content_language: z.string().optional().default("en"),
  marketing_objectives: z.string().optional().default(""),
  competitors: z.array(z.string()).optional().default([]),
  content_preferences: z.string().optional().default(""),
  restricted_topics: z.string().optional().default(""),
  product_specifications: z.string().optional().default(""),
  reference_assets_json: z
    .array(
      z.object({
        label: z.string(),
        url: z.string(),
        type: z.string(),
      })
    )
    .optional()
    .default([]),
});

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data, error } = await supabase
      .from("brands")
      .select("*")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ brands: data ?? [] });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch brands" },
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

    // Optional starter brand creation (Aarohi Enterprise)
    if (body?.starter === "aarohi") {
      const { data: existing } = await supabase
        .from("brands")
        .select("*")
        .eq("owner_id", user.id)
        .ilike("business_name", "Aarohi Enterprise")
        .maybeSingle();

      if (existing) {
        return NextResponse.json({ brand: existing, alreadyExists: true });
      }

      const { data: created, error } = await supabase
        .from("brands")
        .insert({
          owner_id: user.id,
          ...AAROHI_STARTER_BRAND,
          reference_assets_json: [],
        })
        .select()
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      return NextResponse.json({ brand: created }, { status: 201 });
    }

    const parsed = brandSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid brand details", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { data: created, error } = await supabase
      .from("brands")
      .insert({
        owner_id: user.id,
        ...parsed.data,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ brand: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create brand" },
      { status: 500 }
    );
  }
}

