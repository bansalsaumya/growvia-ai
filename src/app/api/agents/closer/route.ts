import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getUserSettings } from "@/lib/settings";
import { fetchRecentInboxMessages } from "@/lib/google/gmail";
import { createCalendarMeeting } from "@/lib/google/calendar";
import {
  analyzeLeadReply,
  generateCloserProposal,
  mapReplyCategoryToLeadStatus,
} from "@/lib/agents/closer";
import { z } from "zod";

const closerActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("sync_replies") }),
  z.object({
    action: z.literal("analyze_reply"),
    lead_id: z.string().uuid(),
    reply_content: z.string().min(1),
  }),
  z.object({
    action: z.literal("save_reply_draft"),
    lead_id: z.string().uuid(),
    subject: z.string().min(1),
    message_body: z.string().min(1),
  }),
  z.object({
    action: z.literal("generate_proposal"),
    lead_id: z.string().uuid(),
    service_name: z.string().min(1),
    notes: z.string().optional(),
  }),
  z.object({
    action: z.literal("book_meeting"),
    lead_id: z.string().uuid(),
    meeting_date: z.string().min(1),
    meeting_notes: z.string().optional().default(""),
    confirmed: z.boolean(),
  }),
]);

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [leadsRes, convsRes, proposalsRes, meetingsRes] = await Promise.all([
      supabase
        .from("leads")
        .select("*")
        .eq("owner_id", user.id)
        .in("lead_status", [
          "replied",
          "interested",
          "meeting_booked",
          "proposal_sent",
          "contacted",
        ])
        .order("updated_at", { ascending: false }),
      supabase
        .from("conversations")
        .select("*, leads(business_name, email)")
        .eq("owner_id", user.id)
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("proposals")
        .select("*, leads(business_name)")
        .eq("owner_id", user.id)
        .order("created_at", { ascending: false })
        .limit(20),
      supabase
        .from("meetings")
        .select("*, leads(business_name, email)")
        .eq("owner_id", user.id)
        .order("meeting_date", { ascending: true })
        .limit(20),
    ]);

    return NextResponse.json({
      leads: leadsRes.data ?? [],
      conversations: convsRes.data ?? [],
      proposals: proposalsRes.data ?? [],
      meetings: meetingsRes.data ?? [],
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load AI Closer" },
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
    const parsed = closerActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const settings = await getUserSettings(user.id);
    const data = parsed.data;

    if (data.action === "sync_replies") {
      const inbox = await fetchRecentInboxMessages(user.id, 15);
      let matched = 0;
      const processed: Array<{ lead_id: string; category: string }> = [];

      for (const msg of inbox) {
        const { data: lead } = await supabase
          .from("leads")
          .select("*")
          .eq("owner_id", user.id)
          .ilike("email", msg.fromEmail)
          .maybeSingle();

        if (!lead) continue;

        // Avoid duplicate conversation entries for same message content
        const { data: existingConv } = await supabase
          .from("conversations")
          .select("id")
          .eq("owner_id", user.id)
          .eq("lead_id", lead.id)
          .eq("email_thread_id", msg.threadId)
          .eq("sender_type", "lead")
          .ilike("message_content", `%${msg.body.slice(0, 60)}%`)
          .maybeSingle();

        if (existingConv) continue;

        const analysis = await analyzeLeadReply({
          provider: settings.ai_provider,
          lead,
          replyContent: msg.body,
          conversationHistory: [],
        });

        await supabase.from("conversations").insert({
          owner_id: user.id,
          lead_id: lead.id,
          email_thread_id: msg.threadId,
          message_content: msg.body,
          sender_type: "lead",
          reply_category: analysis.reply_category,
        });

        // Save suggested reply as draft (never auto-send)
        await supabase.from("messages").insert({
          owner_id: user.id,
          lead_id: lead.id,
          message_type: "suggested_reply",
          subject: `Re: ${msg.subject || lead.business_name}`,
          message_body: analysis.suggested_reply,
          language: settings.default_language,
          generation_status: "generated",
          approval_status: "draft",
        });

        const nextStatus = mapReplyCategoryToLeadStatus(
          analysis.reply_category,
          analysis.opted_out
        );
        await supabase
          .from("leads")
          .update({ lead_status: nextStatus, assigned_agent: "ai_closer" })
          .eq("id", lead.id);

        if (analysis.opted_out && lead.email) {
          await supabase.from("suppression_list").upsert(
            {
              owner_id: user.id,
              email: lead.email.toLowerCase(),
              reason: "reply_opt_out",
            },
            { onConflict: "owner_id,email" }
          );
        } else if (nextStatus !== "not_interested") {
          const followupDate = new Date();
          followupDate.setDate(
            followupDate.getDate() + analysis.suggested_followup_days
          );
          await supabase.from("followups").insert({
            owner_id: user.id,
            lead_id: lead.id,
            followup_date: followupDate.toISOString(),
            followup_type: "email",
            followup_status: "pending",
            notes: `AI Closer follow-up (${analysis.reply_category})`,
          });
        }

        matched++;
        processed.push({ lead_id: lead.id, category: analysis.reply_category });
      }

      return NextResponse.json({
        scanned: inbox.length,
        matched,
        processed,
      });
    }

    if (data.action === "analyze_reply") {
      const { data: lead, error: leadErr } = await supabase
        .from("leads")
        .select("*")
        .eq("id", data.lead_id)
        .eq("owner_id", user.id)
        .single();

      if (leadErr || !lead) {
        return NextResponse.json({ error: "Lead not found" }, { status: 404 });
      }

      const { data: history } = await supabase
        .from("conversations")
        .select("message_content")
        .eq("lead_id", lead.id)
        .order("created_at", { ascending: true });

      const analysis = await analyzeLeadReply({
        provider: settings.ai_provider,
        lead,
        replyContent: data.reply_content,
        conversationHistory: (history ?? []).map((h) => h.message_content),
      });

      await supabase.from("conversations").insert({
        owner_id: user.id,
        lead_id: lead.id,
        message_content: data.reply_content,
        sender_type: "lead",
        reply_category: analysis.reply_category,
      });

      const nextStatus = mapReplyCategoryToLeadStatus(
        analysis.reply_category,
        analysis.opted_out
      );
      await supabase
        .from("leads")
        .update({ lead_status: nextStatus, assigned_agent: "ai_closer" })
        .eq("id", lead.id);

      if (analysis.opted_out && lead.email) {
        await supabase.from("suppression_list").upsert(
          {
            owner_id: user.id,
            email: lead.email.toLowerCase(),
            reason: "reply_opt_out",
          },
          { onConflict: "owner_id,email" }
        );
      }

      return NextResponse.json({ analysis });
    }

    if (data.action === "save_reply_draft") {
      const { data: lead, error: leadErr } = await supabase
        .from("leads")
        .select("id")
        .eq("id", data.lead_id)
        .eq("owner_id", user.id)
        .single();

      if (leadErr || !lead) {
        return NextResponse.json({ error: "Lead not found" }, { status: 404 });
      }

      const { data: savedMessage, error: saveErr } = await supabase
        .from("messages")
        .insert({
          owner_id: user.id,
          lead_id: lead.id,
          message_type: "suggested_reply",
          subject: data.subject,
          message_body: data.message_body,
          language: settings.default_language,
          generation_status: "generated",
          approval_status: "draft",
        })
        .select()
        .single();

      if (saveErr) throw new Error(saveErr.message);
      return NextResponse.json({ message: savedMessage }, { status: 201 });
    }

    if (data.action === "generate_proposal") {
      const { data: lead, error: leadErr } = await supabase
        .from("leads")
        .select("*")
        .eq("id", data.lead_id)
        .eq("owner_id", user.id)
        .single();

      if (leadErr || !lead) {
        return NextResponse.json({ error: "Lead not found" }, { status: 404 });
      }

      const proposalData = await generateCloserProposal({
        provider: settings.ai_provider,
        lead,
        serviceName: data.service_name,
        notes: data.notes,
      });

      const { data: savedProposal, error: saveErr } = await supabase
        .from("proposals")
        .insert({
          owner_id: user.id,
          lead_id: lead.id,
          service_name: proposalData.service_name,
          proposal_content: proposalData.proposal_content,
          quoted_price: proposalData.quoted_price,
          proposal_status: "draft",
        })
        .select()
        .single();

      if (saveErr) throw new Error(saveErr.message);
      return NextResponse.json({ proposal: savedProposal });
    }

    if (data.action === "book_meeting") {
      if (!data.confirmed) {
        return NextResponse.json(
          { error: "Explicit user confirmation is required before booking a meeting." },
          { status: 400 }
        );
      }

      const { data: lead, error: leadErr } = await supabase
        .from("leads")
        .select("*")
        .eq("id", data.lead_id)
        .eq("owner_id", user.id)
        .single();

      if (leadErr || !lead) {
        return NextResponse.json({ error: "Lead not found" }, { status: 404 });
      }

      // Prevent duplicate booking at same timestamp
      const { data: existingMeeting } = await supabase
        .from("meetings")
        .select("id")
        .eq("owner_id", user.id)
        .eq("lead_id", lead.id)
        .eq("meeting_date", new Date(data.meeting_date).toISOString())
        .neq("meeting_status", "cancelled")
        .maybeSingle();

      if (existingMeeting) {
        return NextResponse.json(
          { error: "A meeting for this lead at this time already exists." },
          { status: 409 }
        );
      }

      const cal = await createCalendarMeeting({
        ownerId: user.id,
        summary: `Discovery Call: ${lead.business_name} & Growvia`,
        description:
          data.meeting_notes ||
          `Discovery call regarding ${lead.industry} digital growth.`,
        startTimeIso: new Date(data.meeting_date).toISOString(),
        attendeeEmail: lead.email,
      });

      const { data: savedMeeting, error: meetErr } = await supabase
        .from("meetings")
        .insert({
          owner_id: user.id,
          lead_id: lead.id,
          calendar_event_id: cal.eventId || null,
          meeting_date: new Date(data.meeting_date).toISOString(),
          meeting_status: "confirmed",
          meeting_notes: data.meeting_notes,
        })
        .select()
        .single();

      if (meetErr) throw new Error(meetErr.message);

      await supabase
        .from("leads")
        .update({ lead_status: "meeting_booked" })
        .eq("id", lead.id);

      return NextResponse.json({
        meeting: savedMeeting,
        calendar_link: cal.htmlLink,
      });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "AI Closer action failed" },
      { status: 400 }
    );
  }
}

