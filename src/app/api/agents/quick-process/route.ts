import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getUserSettings } from "@/lib/settings";
import { runWebsiteAudit } from "@/lib/agents/website-auditor";
import { calculateLeadScore } from "@/lib/agents/scoring";
import { generatePersonalizedMessage } from "@/lib/agents/writer";
import { z } from "zod";

const quickProcessSchema = z.object({
  lead_id: z.string().uuid(),
});

/**
 * 1-Click Pipeline for a single lead:
 * Runs Website Auditor -> updates lead score -> generates AI Writer pitch draft.
 */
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
    const parsed = quickProcessSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid lead_id", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { data: lead, error: leadErr } = await supabase
      .from("leads")
      .select("*")
      .eq("id", parsed.data.lead_id)
      .eq("owner_id", user.id)
      .single();

    if (leadErr || !lead) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }

    // Step 1: Website Audit
    const auditOutput = await runWebsiteAudit({
      businessName: lead.business_name,
      industry: lead.industry,
      websiteUrl: lead.website_url,
    });

    const { data: savedAudit, error: auditErr } = await supabase
      .from("audits")
      .insert({
        owner_id: user.id,
        lead_id: lead.id,
        website_url: auditOutput.website_url,
        performance_score: auditOutput.performance_score,
        seo_score: auditOutput.seo_score,
        mobile_status: auditOutput.mobile_status,
        security_status: auditOutput.security_status,
        issues_json: auditOutput.issues,
        recommendations_json: auditOutput.recommendations,
        audit_status: auditOutput.audit_status,
      })
      .select()
      .single();

    if (auditErr || !savedAudit) {
      return NextResponse.json(
        { error: auditErr?.message || "Failed to save audit" },
        { status: 500 }
      );
    }

    // Step 2: Update Lead Score
    const newScore = calculateLeadScore({
      industry: lead.industry,
      website_url: lead.website_url,
      website_status: lead.website_status,
      email: lead.email,
      phone: lead.phone,
      source_url: lead.source_url,
      performance_score: auditOutput.performance_score,
      seo_score: auditOutput.seo_score,
      mobile_status: auditOutput.mobile_status,
      security_status: auditOutput.security_status,
      issues: auditOutput.issues,
    });

    // Step 3: Generate AI Writer Pitch Draft
    const [settings, profileRes] = await Promise.all([
      getUserSettings(user.id),
      supabase
        .from("profiles")
        .select("full_name")
        .eq("id", user.id)
        .maybeSingle(),
    ]);

    const senderName = profileRes.data?.full_name || "Saumya Bansal";
    const generated = await generatePersonalizedMessage({
      provider: settings.ai_provider,
      lead,
      audit: savedAudit,
      messageType: "cold_email",
      language: settings.default_language,
      tone: settings.default_tone,
      senderName,
    });

    const { data: savedMessage, error: msgErr } = await supabase
      .from("messages")
      .insert({
        owner_id: user.id,
        lead_id: lead.id,
        message_type: "cold_email",
        subject: generated.subject,
        message_body: generated.message_body,
        language: settings.default_language,
        generation_status: "generated",
        approval_status: "draft",
      })
      .select()
      .single();

    if (msgErr || !savedMessage) {
      return NextResponse.json(
        { error: msgErr?.message || "Failed to save pitch draft" },
        { status: 500 }
      );
    }

    await supabase
      .from("leads")
      .update({
        lead_score: newScore,
        lead_status: "draft_ready",
        assigned_agent: "ai_writer",
      })
      .eq("id", lead.id)
      .eq("owner_id", user.id);

    return NextResponse.json({
      ok: true,
      audit: savedAudit,
      message: savedMessage,
      lead_score: newScore,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Quick process failed" },
      { status: 500 }
    );
  }
}

