import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod";

const updateBrandSchema = z.object({
  business_name: z.string().min(1).max(200).optional(),
  website_url: z.string().nullable().optional(),
  industry: z.string().optional(),
  description: z.string().optional(),
  products_services: z.array(z.string()).optional(),
  target_audience: z.array(z.string()).optional(),
  location: z.string().optional(),
  contact_number: z.string().nullable().optional(),
  email_address: z.string().nullable().optional(),
  instagram_handle: z.string().nullable().optional(),
  facebook_page_name: z.string().nullable().optional(),
  logo_url: z.string().nullable().optional(),
  primary_color: z.string().optional(),
  secondary_color: z.string().optional(),
  preferred_fonts: z.string().optional(),
  tone_of_voice: z.string().optional(),
  content_language: z.string().optional(),
  marketing_objectives: z.string().optional(),
  competitors: z.array(z.string()).optional(),
  content_preferences: z.string().optional(),
  restricted_topics: z.string().optional(),
  product_specifications: z.string().optional(),
  is_active: z.boolean().optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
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
      .eq("id", id)
      .eq("owner_id", user.id)
      .single();

    if (error || !data) {
      return NextResponse.json({ error: "Brand not found" }, { status: 404 });
    }

    return NextResponse.json({ brand: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load brand" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = updateBrandSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid brand update", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("brands")
      .update(parsed.data)
      .eq("id", id)
      .eq("owner_id", user.id)
      .select()
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message || "Failed to update brand" },
        { status: 400 }
      );
    }

    return NextResponse.json({ brand: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update brand" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { error } = await supabase
      .from("brands")
      .delete()
      .eq("id", id)
      .eq("owner_id", user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete brand" },
      { status: 500 }
    );
  }
}

