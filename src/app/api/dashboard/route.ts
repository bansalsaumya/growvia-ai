import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [
      leadsRes,
      auditsRes,
      messagesRes,
      emailsRes,
      repliesRes,
      meetingsRes,
      recentLeadsRes,
      logsRes,
    ] = await Promise.all([
      supabase
        .from("leads")
        .select("id, verification_status, lead_score, lead_status", {
          count: "exact",
        })
        .eq("owner_id", user.id),
      supabase
        .from("audits")
        .select("id", { count: "exact", head: true })
        .eq("owner_id", user.id)
        .in("audit_status", ["completed", "opportunity_report"]),
      supabase
        .from("messages")
        .select("id", { count: "exact", head: true })
        .eq("owner_id", user.id),
      supabase
        .from("email_logs")
        .select("id", { count: "exact", head: true })
        .eq("owner_id", user.id)
        .eq("sending_status", "sent"),
      supabase
        .from("conversations")
        .select("id", { count: "exact", head: true })
        .eq("owner_id", user.id)
        .eq("sender_type", "lead"),
      supabase
        .from("meetings")
        .select("id", { count: "exact", head: true })
        .eq("owner_id", user.id)
        .in("meeting_status", ["proposed", "confirmed", "completed"]),
      supabase
        .from("leads")
        .select(
          "id, business_name, industry, city, country, lead_score, lead_status, verification_status, discovered_at"
        )
        .eq("owner_id", user.id)
        .order("discovered_at", { ascending: false })
        .limit(8),
      supabase
        .from("automation_logs")
        .select(
          "id, workflow_name, agent_name, execution_status, started_at, completed_at, error_message"
        )
        .eq("owner_id", user.id)
        .order("started_at", { ascending: false })
        .limit(8),
    ]);

    const leads = leadsRes.data ?? [];
    const totalLeads = leadsRes.count ?? leads.length;
    const verifiedLeads = leads.filter(
      (l) => l.verification_status === "verified"
    ).length;
    const highPriorityLeads = leads.filter((l) => l.lead_score >= 70).length;

    return NextResponse.json({
      stats: {
        totalLeads,
        verifiedLeads,
        auditedWebsites: auditsRes.count ?? 0,
        highPriorityLeads,
        messagesGenerated: messagesRes.count ?? 0,
        emailsSent: emailsRes.count ?? 0,
        repliesReceived: repliesRes.count ?? 0,
        meetingsBooked: meetingsRes.count ?? 0,
      },
      recentLeads: recentLeadsRes.data ?? [],
      recentLogs: logsRes.data ?? [],
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load dashboard" },
      { status: 500 }
    );
  }
}

