import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { normalizeWebsiteUrl, verifyWebsiteAndExtractPublicInfo } from "@/lib/agents/lead-hunter";
import { calculateLeadScore } from "@/lib/agents/scoring";
import { z } from "zod";

const manualLeadSchema = z.object({
  business_name: z.string().min(1).max(200),
  industry: z.string().min(1).max(100),
  country: z.string().min(1).max(100),
  city: z.string().max(100).optional().default(""),
  website_url: z.string().url().optional().or(z.literal("")),
  email: z.string().email().optional().or(z.literal("")),
  phone: z.string().max(50).optional().or(z.literal("")),
  source_url: z.string().min(1).optional().default("manual_entry"),
  notes: z.string().max(2000).optional().default(""),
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

    const { searchParams } = new URL(req.url);
    const rawSearch = searchParams.get("search")?.trim() || "";
    const search = rawSearch.replace(/[,()]/g, " ").trim();
    const status = searchParams.get("status")?.trim() || "";
    const industry = searchParams.get("industry")?.trim() || "";
    const sort = searchParams.get("sort") || "discovered_at";

    let query = supabase
      .from("leads")
      .select("*")
      .eq("owner_id", user.id);

    if (search) {
      query = query.or(
        `business_name.ilike.%${search}%,city.ilike.%${search}%,email.ilike.%${search}%,website_url.ilike.%${search}%`
      );
    }
    if (status) {
      query = query.eq("lead_status", status);
    }
    if (industry) {
      query = query.eq("industry", industry);
    }

    if (sort === "lead_score") {
      query = query.order("lead_score", { ascending: false });
    } else {
      query = query.order("discovered_at", { ascending: false });
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ leads: data ?? [] });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch leads" },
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
    const parsed = manualLeadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid lead input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const websiteUrl = input.website_url ? input.website_url.trim() : null;
    const normalized = normalizeWebsiteUrl(websiteUrl);
    const verification = await verifyWebsiteAndExtractPublicInfo(websiteUrl);
    const email = input.email ? input.email.trim().toLowerCase() : verification.email;
    const phone = input.phone ? input.phone.trim() : null;

    const score = calculateLeadScore({
      industry: input.industry,
      website_url: websiteUrl,
      website_status: verification.website_status,
      email,
      phone,
      source_url: input.source_url,
    });

    const { data, error } = await supabase
      .from("leads")
      .insert({
        owner_id: user.id,
        business_name: input.business_name.trim(),
        industry: input.industry.trim(),
        country: input.country.trim(),
        city: input.city.trim(),
        website_url: websiteUrl,
        normalized_website: normalized,
        email,
        phone,
        instagram_url: verification.instagram_url,
        linkedin_url: verification.linkedin_url,
        source_url: input.source_url,
        verification_status: email || phone || verification.website_status === "active" ? "verified" : "partial",
        website_status: verification.website_status,
        lead_score: score,
        lead_status: "new",
        assigned_agent: "lead_hunter",
        notes: input.notes,
      })
      .select()
      .single();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json(
          { error: "A lead with this website already exists in your CRM." },
          { status: 409 }
        );
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ lead: data }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create lead" },
      { status: 500 }
    );
  }
}

