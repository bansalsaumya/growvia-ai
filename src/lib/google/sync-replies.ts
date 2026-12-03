import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchRecentInboxMessages } from "@/lib/google/gmail";
import {
  analyzeLeadReply,
  mapReplyCategoryToLeadStatus,
} from "@/lib/agents/closer";
import type { AIProviderName } from "@/lib/ai/provider";

export async function syncGmailRepliesForOwner(params: {
  db: SupabaseClient;
  ownerId: string;
  aiProvider: AIProviderName;
  defaultLanguage: "en" | "hi";
  maxMessages?: number;
}): Promise<{
  scanned: number;
  matched: number;
  processed: Array<{ lead_id: string; category: string }>;
}> {
  const { db, ownerId, aiProvider, defaultLanguage, maxMessages = 15 } = params;
  const inbox = await fetchRecentInboxMessages(ownerId, maxMessages);
  let matched = 0;
  const processed: Array<{ lead_id: string; category: string }> = [];

  for (const msg of inbox) {
    if (!msg.body.trim()) continue;

    const { data: lead } = await db
      .from("leads")
      .select("*")
      .eq("owner_id", ownerId)
      .ilike("email", msg.fromEmail)
      .maybeSingle();

    if (!lead) continue;

    // Avoid duplicate conversation entries for same thread + message snippet
    const { data: existingConv } = await db
      .from("conversations")
      .select("id")
      .eq("owner_id", ownerId)
      .eq("lead_id", lead.id)
      .eq("email_thread_id", msg.threadId)
      .eq("sender_type", "lead")
      .ilike("message_content", `%${msg.body.slice(0, 60)}%`)
      .maybeSingle();

    if (existingConv) continue;

    const analysis = await analyzeLeadReply({
      provider: aiProvider,
      lead,
      replyContent: msg.body,
      conversationHistory: [],
    });

    await db.from("conversations").insert({
      owner_id: ownerId,
      lead_id: lead.id,
      email_thread_id: msg.threadId,
      message_content: msg.body,
      sender_type: "lead",
      reply_category: analysis.reply_category,
    });

    // Save suggested reply as draft (never auto-send)
    await db.from("messages").insert({
      owner_id: ownerId,
      lead_id: lead.id,
      message_type: "suggested_reply",
      subject: `Re: ${msg.subject || lead.business_name}`,
      message_body: analysis.suggested_reply,
      language: defaultLanguage,
      generation_status: "generated",
      approval_status: "draft",
    });

    const nextStatus = mapReplyCategoryToLeadStatus(
      analysis.reply_category,
      analysis.opted_out
    );
    await db
      .from("leads")
      .update({ lead_status: nextStatus, assigned_agent: "ai_closer" })
      .eq("id", lead.id);

    if (analysis.opted_out && lead.email) {
      await db.from("suppression_list").upsert(
        {
          owner_id: ownerId,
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
      await db.from("followups").insert({
        owner_id: ownerId,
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

  return { scanned: inbox.length, matched, processed };
}

