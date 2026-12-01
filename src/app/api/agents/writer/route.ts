import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getUserSettings } from "@/lib/settings";
import { generatePersonalizedMessage } from "@/lib/agents/writer";
import { z } from "zod";

const generateSchema = z.object({
  lead_id: z.string().uuid(),
  message_type: z.enum([
    "cold_email",
    "whatsapp",
    "linkedin",
    "followup_email",
    "followup_message",
    "website_proposal",
    "service_recommendation",
    "project_proposal",
    "quotation",
    "meeting_request",
  ]),
  language: z.enum(["en", "hi"]).default("en"),
  tone: z
    .enum(["professional", "friendly", "short_direct", "international"])
    .default("professional"),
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
    const status = searchParams.get("approval_status");

    let query = supabase
      .from("messages")
      .select("*, leads(business_name, email, phone, industry)")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50);

    if (status) {
      query = query.eq("approval_status", status);
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ messages: data ?? [] });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load messages" },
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
    const parsed = generateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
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

    const { data: latestAudit } = await supabase
      .from("audits")
      .select("*")
      .eq("lead_id", lead.id)
      .eq("owner_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("id", user.id)
      .maybeSingle();

    const settings = await getUserSettings(user.id);

    const { data: logRow } = await supabase
      .from("automation_logs")
      .insert({
        owner_id: user.id,
        workflow_name: "Message Generation",
        agent_name: "ai_writer",
        execution_status: "running",
        input_summary: {
          lead_id: lead.id,
          message_type: parsed.data.message_type,
          language: parsed.data.language,
        },
      })
      .select("id")
      .single();
    logId = logRow?.id ?? null;

    const generated = await generatePersonalizedMessage({
      provider: settings.ai_provider,
      lead,
      audit: latestAudit ?? null,
      messageType: parsed.data.message_type,
      language: parsed.data.language,
      tone: parsed.data.tone,
      senderName: profile?.full_name || "Saumya Bansal",
    });

    const { data: savedMessage, error: saveErr } = await supabase
      .from("messages")
      .insert({
        owner_id: user.id,
        lead_id: lead.id,
        message_type: parsed.data.message_type,
        subject: generated.subject,
        message_body: generated.message_body,
        language: parsed.data.language,
        generation_status: "generated",
        approval_status: "draft",
      })
      .select()
      .single();

    if (saveErr) throw new Error(saveErr.message);

    if (lead.lead_status === "new" || lead.lead_status === "audited") {
      await supabase
        .from("leads")
        .update({ lead_status: "draft_ready", assigned_agent: "ai_writer" })
        .eq("id", lead.id);
    }

    if (logId) {
      await supabase
        .from("automation_logs")
        .update({
          execution_status: "completed",
          output_summary: { message_id: savedMessage.id },
          completed_at: new Date().toISOString(),
        })
        .eq("id", logId);
    }

    return NextResponse.json({ message: savedMessage });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Message generation failed";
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
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

