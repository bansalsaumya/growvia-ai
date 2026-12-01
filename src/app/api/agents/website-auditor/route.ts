import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { runWebsiteAudit } from "@/lib/agents/website-auditor";
import { calculateLeadScore } from "@/lib/agents/scoring";
import { z } from "zod";

const auditRequestSchema = z.object({
  lead_id: z.string().uuid().optional(),
  website_url: z.string().url().optional(),
  business_name: z.string().optional(),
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
      .from("audits")
      .select("*, leads(business_name, industry, city, country)")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: false })
      .limit(30);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ audits: data ?? [] });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load audits" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let logId: string | null = null;
  try {
    const body = await req.json();
    const parsed = auditRequestSchema.safeParse(body);
    if (!parsed.success || (!parsed.data.lead_id && !parsed.data.website_url)) {
      return NextResponse.json(
        { error: "Provide either lead_id or a valid website_url." },
        { status: 400 }
      );
    }

    let leadRecord = null;
    if (parsed.data.lead_id) {
      const { data: lead, error: leadErr } = await supabase
        .from("leads")
        .select("*")
        .eq("id", parsed.data.lead_id)
        .eq("owner_id", user.id)
        .single();

      if (leadErr || !lead) {
        return NextResponse.json({ error: "Lead not found" }, { status: 404 });
      }
      leadRecord = lead;
    }

    const { data: logRow } = await supabase
      .from("automation_logs")
      .insert({
        owner_id: user.id,
        workflow_name: "Website Audit",
        agent_name: "website_auditor",
        execution_status: "running",
        input_summary: {
          lead_id: leadRecord?.id ?? null,
          website_url: parsed.data.website_url ?? leadRecord?.website_url ?? null,
        },
      })
      .select("id")
      .single();
    logId = logRow?.id ?? null;

    const auditOutput = await runWebsiteAudit({
      businessName:
        leadRecord?.business_name || parsed.data.business_name || "Target Business",
      industry: leadRecord?.industry || "Local Business",
      websiteUrl: parsed.data.website_url ?? leadRecord?.website_url ?? null,
    });

    if (leadRecord) {
      const { data: savedAudit, error: insertErr } = await supabase
        .from("audits")
        .insert({
          owner_id: user.id,
          lead_id: leadRecord.id,
          ...auditOutput,
        })
        .select()
        .single();

      if (insertErr) {
        throw new Error(insertErr.message);
      }

      const newScore = calculateLeadScore({
        industry: leadRecord.industry,
        website_url: leadRecord.website_url,
        website_status: leadRecord.website_status,
        email: leadRecord.email,
        phone: leadRecord.phone,
        source_url: leadRecord.source_url,
        performance_score: auditOutput.performance_score,
        seo_score: auditOutput.seo_score,
        mobile_status: auditOutput.mobile_status,
        security_status: auditOutput.security_status,
        issues: auditOutput.issues,
      });

      await supabase
        .from("leads")
        .update({
          lead_score: newScore,
          lead_status:
            leadRecord.lead_status === "new" ? "audited" : leadRecord.lead_status,
          assigned_agent: "website_auditor",
        })
        .eq("id", leadRecord.id);

      if (logId) {
        await supabase
          .from("automation_logs")
          .update({
            execution_status: "completed",
            output_summary: {
              audit_id: savedAudit.id,
              audit_status: auditOutput.audit_status,
              issues_found: auditOutput.issues.length,
              new_lead_score: newScore,
            },
            completed_at: new Date().toISOString(),
          })
          .eq("id", logId);
      }

      return NextResponse.json({
        audit: savedAudit,
        updated_lead_score: newScore,
      });
    }

    // Standalone URL audit (not attached to a lead)
    if (logId) {
      await supabase
        .from("automation_logs")
        .update({
          execution_status: "completed",
          output_summary: {
            audit_status: auditOutput.audit_status,
            issues_found: auditOutput.issues.length,
          },
          completed_at: new Date().toISOString(),
        })
        .eq("id", logId);
    }

    return NextResponse.json({ audit: auditOutput });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Website audit failed";
    if (logId) {
      await supabase
        .from("automation_logs")
        .update({
          execution_status: "failed",
          error_message: msg,
          completed_at: new Date().toISOString(),
        })
        .eq("id", logId);
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

