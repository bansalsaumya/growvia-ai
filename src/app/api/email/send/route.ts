import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getUserSettings } from "@/lib/settings";
import { sendGmailMessage } from "@/lib/google/gmail";
import { z } from "zod";

const sendEmailSchema = z.object({
  message_id: z.string().uuid(),
});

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
    const parsed = sendEmailSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid message_id" }, { status: 400 });
    }

    const { data: msg, error: msgErr } = await supabase
      .from("messages")
      .select("*, leads(*)")
      .eq("id", parsed.data.message_id)
      .eq("owner_id", user.id)
      .single();

    if (msgErr || !msg) {
      return NextResponse.json({ error: "Message not found" }, { status: 404 });
    }

    if (msg.approval_status !== "approved") {
      return NextResponse.json(
        { error: "Message must be approved before sending." },
        { status: 400 }
      );
    }

    const lead = msg.leads;
    if (!lead || !lead.email) {
      return NextResponse.json(
        { error: "Lead does not have a verified email address." },
        { status: 400 }
      );
    }

    if (
      lead.lead_status === "do_not_contact" ||
      lead.lead_status === "not_interested"
    ) {
      return NextResponse.json(
        { error: `Cannot send email: lead is marked ${lead.lead_status}.` },
        { status: 403 }
      );
    }

    const recipientEmail = lead.email.toLowerCase();

    // Check suppression list
    const { data: suppressed } = await supabase
      .from("suppression_list")
      .select("id")
      .eq("owner_id", user.id)
      .eq("email", recipientEmail)
      .maybeSingle();

    if (suppressed) {
      await supabase.from("email_logs").insert({
        owner_id: user.id,
        lead_id: lead.id,
        recipient_email: recipientEmail,
        subject: msg.subject,
        email_body: msg.message_body,
        sending_status: "blocked",
        error_message: "Recipient is on the suppression list.",
      });
      return NextResponse.json(
        { error: "Recipient email is on the suppression list." },
        { status: 403 }
      );
    }

    // Check daily sending limit
    const settings = await getUserSettings(user.id);
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const { count: sentToday } = await supabase
      .from("email_logs")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", user.id)
      .eq("sending_status", "sent")
      .gte("sent_at", startOfDay.toISOString());

    if ((sentToday ?? 0) >= settings.daily_send_limit) {
      return NextResponse.json(
        {
          error: `Daily sending limit (${settings.daily_send_limit}) reached.`,
        },
        { status: 429 }
      );
    }

    // Duplicate prevention
    const { data: duplicateLog } = await supabase
      .from("email_logs")
      .select("id")
      .eq("owner_id", user.id)
      .eq("lead_id", lead.id)
      .eq("subject", msg.subject)
      .eq("sending_status", "sent")
      .maybeSingle();

    if (duplicateLog) {
      return NextResponse.json(
        { error: "Duplicate email prevented: same subject already sent to this lead." },
        { status: 409 }
      );
    }

    try {
      const sent = await sendGmailMessage({
        ownerId: user.id,
        to: recipientEmail,
        subject: msg.subject,
        body: msg.message_body,
      });

      await supabase.from("email_logs").insert({
        owner_id: user.id,
        lead_id: lead.id,
        recipient_email: recipientEmail,
        subject: msg.subject,
        email_body: msg.message_body,
        provider_message_id: sent.messageId,
        sending_status: "sent",
        sent_at: new Date().toISOString(),
      });

      await supabase
        .from("messages")
        .update({ approval_status: "sent" })
        .eq("id", msg.id);

      await supabase.from("conversations").insert({
        owner_id: user.id,
        lead_id: lead.id,
        email_thread_id: sent.threadId,
        message_content: `Subject: ${msg.subject}\n\n${msg.message_body}`,
        sender_type: "owner",
      });

      await supabase
        .from("leads")
        .update({
          lead_status:
            lead.lead_status === "new" ||
            lead.lead_status === "audited" ||
            lead.lead_status === "draft_ready"
              ? "contacted"
              : lead.lead_status,
        })
        .eq("id", lead.id);

      return NextResponse.json({
        ok: true,
        provider_message_id: sent.messageId,
        thread_id: sent.threadId,
      });
    } catch (sendErr) {
      const errMsg =
        sendErr instanceof Error ? sendErr.message : "Gmail send failed";
      await supabase.from("email_logs").insert({
        owner_id: user.id,
        lead_id: lead.id,
        recipient_email: recipientEmail,
        subject: msg.subject,
        email_body: msg.message_body,
        sending_status: "failed",
        error_message: errMsg,
      });
      return NextResponse.json({ error: errMsg }, { status: 400 });
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Send request failed" },
      { status: 500 }
    );
  }
}

