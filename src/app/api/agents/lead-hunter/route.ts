import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { runLeadHunter } from "@/lib/agents/lead-hunter";
import { z } from "zod";

const huntSchema = z
  .object({
    country: z.string().min(1),
    city: z.string().optional().default(""),
    industries: z.array(z.string().min(1)).optional().default([]),
    customQuery: z.string().optional().default(""),
    limit: z.number().int().min(1).max(30).default(10),
    websiteRequirement: z
      .enum(["all", "with_website", "without_website"])
      .default("all"),
    minScore: z.number().int().min(0).max(100).default(0),
  })
  .refine((d) => d.industries.length > 0 || d.customQuery.trim().length > 0, {
    message: "Please select at least one industry or enter a custom keyword.",
  });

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
    const parsed = huntSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid search parameters", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { data: logRow } = await supabase
      .from("automation_logs")
      .insert({
        owner_id: user.id,
        workflow_name: "Lead Discovery",
        agent_name: "lead_hunter",
        execution_status: "running",
        input_summary: parsed.data,
      })
      .select("id")
      .single();
    logId = logRow?.id ?? null;

    const result = await runLeadHunter(parsed.data);

    let savedCount = 0;
    let duplicateCount = 0;
    const savedLeads = [];

    for (const lead of result.leads) {
      // Check duplicate by normalized_website or business_name + city
      if (lead.normalized_website) {
        const { data: existing } = await supabase
          .from("leads")
          .select("id")
          .eq("owner_id", user.id)
          .eq("normalized_website", lead.normalized_website)
          .maybeSingle();

        if (existing) {
          duplicateCount++;
          continue;
        }
      } else {
        const { data: existingByName } = await supabase
          .from("leads")
          .select("id")
          .eq("owner_id", user.id)
          .ilike("business_name", lead.business_name)
          .ilike("city", lead.city)
          .maybeSingle();

        if (existingByName) {
          duplicateCount++;
          continue;
        }
      }

      const { data: inserted, error: insertErr } = await supabase
        .from("leads")
        .insert({
          owner_id: user.id,
          ...lead,
          lead_status: "new",
          assigned_agent: "lead_hunter",
        })
        .select()
        .single();

      if (!insertErr && inserted) {
        savedCount++;
        savedLeads.push(inserted);
      }
    }

    if (logId) {
      await supabase
        .from("automation_logs")
        .update({
          execution_status: "completed",
          output_summary: {
            discovered: result.leads.length,
            saved: savedCount,
            duplicates_skipped: duplicateCount,
            errors: result.errors,
          },
          completed_at: new Date().toISOString(),
        })
        .eq("id", logId);
    }

    return NextResponse.json({
      discovered: result.leads.length,
      savedCount,
      duplicateCount,
      leads: savedLeads,
      errors: result.errors,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Lead Hunter failed";
    if (logId) {
      await supabase
        .from("automation_logs")
        .update({
          execution_status: "failed",
          error_message: message,
          completed_at: new Date().toISOString(),
        })
        .eq("id", logId);
    }
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

