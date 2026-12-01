import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

async function buildReportForWindow(
  ownerId: string,
  sinceIso: string
) {
  const supabase = await createClient();

  const [
    leadsRes,
    auditsRes,
    messagesRes,
    emailsRes,
    repliesRes,
    meetingsRes,
    logsRes,
  ] = await Promise.all([
    supabase
      .from("leads")
      .select("id, verification_status, lead_score, lead_status")
      .eq("owner_id", ownerId)
      .gte("discovered_at", sinceIso),
    supabase
      .from("audits")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", ownerId)
      .gte("created_at", sinceIso),
    supabase
      .from("messages")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", ownerId)
      .gte("created_at", sinceIso),
    supabase
      .from("email_logs")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", ownerId)
      .eq("sending_status", "sent")
      .gte("sent_at", sinceIso),
    supabase
      .from("conversations")
      .select("id, reply_category")
      .eq("owner_id", ownerId)
      .eq("sender_type", "lead")
      .gte("created_at", sinceIso),
    supabase
      .from("meetings")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", ownerId)
      .gte("meeting_date", sinceIso),
    supabase
      .from("automation_logs")
      .select("agent_name, execution_status")
      .eq("owner_id", ownerId)
      .gte("started_at", sinceIso),
  ]);

  const leads = leadsRes.data ?? [];
  const replies = repliesRes.data ?? [];
  const logs = logsRes.data ?? [];

  const agentStats: Record<string, { completed: number; failed: number }> = {};
  for (const log of logs) {
    if (!agentStats[log.agent_name]) {
      agentStats[log.agent_name] = { completed: 0, failed: 0 };
    }
    if (log.execution_status === "completed") agentStats[log.agent_name].completed++;
    if (log.execution_status === "failed") agentStats[log.agent_name].failed++;
  }

  return {
    leadsDiscovered: leads.length,
    verifiedLeads: leads.filter((l) => l.verification_status === "verified").length,
    websitesAudited: auditsRes.count ?? 0,
    highPriorityLeads: leads.filter((l) => l.lead_score >= 70).length,
    messagesGenerated: messagesRes.count ?? 0,
    emailsSent: emailsRes.count ?? 0,
    repliesReceived: replies.length,
    interestedLeads: leads.filter((l) => l.lead_status === "interested").length,
    meetingsBooked: meetingsRes.count ?? 0,
    clientsConverted: leads.filter((l) => l.lead_status === "converted").length,
    agentStats,
  };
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

    const { searchParams } = new URL(req.url);
    const period = searchParams.get("period") === "weekly" ? "weekly" : "daily";

    const now = new Date();
    const since = new Date(now);
    since.setDate(now.getDate() - (period === "weekly" ? 7 : 1));

    const report = await buildReportForWindow(user.id, since.toISOString());

    return NextResponse.json({
      period,
      since: since.toISOString(),
      generatedAt: now.toISOString(),
      report,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate report" },
      { status: 500 }
    );
  }
}

