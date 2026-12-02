import { createServiceRoleClient } from "@/lib/supabase/server";
import { DEFAULT_APP_SETTINGS } from "@/lib/constants";
import { runLeadHunter } from "@/lib/agents/lead-hunter";
import { runWebsiteAudit } from "@/lib/agents/website-auditor";
import { calculateLeadScore } from "@/lib/agents/scoring";
import { generatePersonalizedMessage } from "@/lib/agents/writer";
import { sendGmailMessage } from "@/lib/google/gmail";
import { syncGmailRepliesForOwner } from "@/lib/google/sync-replies";

export interface AutomationRunSummary {
  discovered: number;
  savedLeads: number;
  audited: number;
  draftsGenerated: number;
  followupsProcessed: number;
  autoEmailsSent: number;
  repliesSynced: number;
  errors: string[];
}

export async function runFullPipelineForOwner(
  ownerId: string,
  trigger: "manual" | "cron" | "retry" = "manual"
): Promise<AutomationRunSummary> {
  const admin = createServiceRoleClient();

  // Prevent duplicate concurrent runs for the same owner
  const { data: activeRun } = await admin
    .from("automation_logs")
    .select("id")
    .eq("owner_id", ownerId)
    .eq("workflow_name", "Daily Full Pipeline")
    .eq("execution_status", "running")
    .maybeSingle();

  if (activeRun) {
    throw new Error(
      "A pipeline execution is already running. Duplicate execution prevented."
    );
  }

  // Load owner settings
  const { data: settingRows } = await admin
    .from("settings")
    .select("setting_key, setting_value")
    .eq("owner_id", ownerId);

  const settings: Record<string, unknown> = { ...DEFAULT_APP_SETTINGS };
  for (const row of settingRows ?? []) {
    settings[row.setting_key] = row.setting_value;
  }

  const { data: profile } = await admin
    .from("profiles")
    .select("full_name")
    .eq("id", ownerId)
    .maybeSingle();

  const senderName = profile?.full_name || "Saumya Bansal";
  const aiProvider = (settings.ai_provider as "gemini" | "anthropic") || "gemini";
  const language = (settings.default_language as "en" | "hi") || "en";
  const tone =
    (settings.default_tone as
      | "professional"
      | "friendly"
      | "short_direct"
      | "international") || "professional";

  const { data: logRow } = await admin
    .from("automation_logs")
    .insert({
      owner_id: ownerId,
      workflow_name: "Daily Full Pipeline",
      agent_name: "automation_engine",
      execution_status: "running",
      input_summary: {
        trigger,
        country: settings.automation_country,
        city: settings.automation_city,
        industries: settings.automation_industries,
      },
    })
    .select("id")
    .single();

  const summary: AutomationRunSummary = {
    discovered: 0,
    savedLeads: 0,
    audited: 0,
    draftsGenerated: 0,
    followupsProcessed: 0,
    autoEmailsSent: 0,
    repliesSynced: 0,
    errors: [],
  };

  try {
    // STEP 1 & 2: Lead Hunter & Verification
    const huntRes = await runLeadHunter({
      country: String(settings.automation_country || "India"),
      city: String(settings.automation_city || "Delhi"),
      industries: Array.isArray(settings.automation_industries)
        ? (settings.automation_industries as string[])
        : ["Real Estate"],
      limit: Number(settings.automation_lead_limit || 5),
      websiteRequirement: "all",
      minScore: Number(settings.automation_min_score || 0),
    });

    summary.discovered = huntRes.leads.length;
    summary.errors.push(...huntRes.errors);

    for (const candidate of huntRes.leads) {
      if (candidate.normalized_website) {
        const { data: dup } = await admin
          .from("leads")
          .select("id")
          .eq("owner_id", ownerId)
          .eq("normalized_website", candidate.normalized_website)
          .maybeSingle();
        if (dup) continue;
      }

      const { data: insertedLead, error: insErr } = await admin
        .from("leads")
        .insert({
          owner_id: ownerId,
          ...candidate,
          lead_status: "new",
          assigned_agent: "lead_hunter",
        })
        .select()
        .single();

      if (insErr || !insertedLead) continue;
      summary.savedLeads++;

      // STEP 3 & 4: Automatic Website Audit & Score Update
      try {
        const auditRes = await runWebsiteAudit({
          businessName: insertedLead.business_name,
          industry: insertedLead.industry,
          websiteUrl: insertedLead.website_url,
        });

        const { data: savedAudit } = await admin
          .from("audits")
          .insert({
            owner_id: ownerId,
            lead_id: insertedLead.id,
            ...auditRes,
          })
          .select()
          .single();

        summary.audited++;

        const updatedScore = calculateLeadScore({
          industry: insertedLead.industry,
          website_url: insertedLead.website_url,
          website_status: insertedLead.website_status,
          email: insertedLead.email,
          phone: insertedLead.phone,
          source_url: insertedLead.source_url,
          performance_score: auditRes.performance_score,
          seo_score: auditRes.seo_score,
          mobile_status: auditRes.mobile_status,
          security_status: auditRes.security_status,
          issues: auditRes.issues,
        });

        await admin
          .from("leads")
          .update({
            lead_score: updatedScore,
            lead_status: "audited",
            assigned_agent: "website_auditor",
          })
          .eq("id", insertedLead.id);

        // STEP 5: Generate personalized outreach drafts (only if AI key is configured)
        const hasAiKey =
          (aiProvider === "gemini" && Boolean(process.env.GEMINI_API_KEY)) ||
          (aiProvider === "anthropic" && Boolean(process.env.ANTHROPIC_API_KEY));

        if (hasAiKey) {
          for (const msgType of [
            "cold_email",
            "whatsapp",
            "followup_email",
          ] as const) {
            const generated = await generatePersonalizedMessage({
              provider: aiProvider,
              lead: insertedLead,
              audit: savedAudit ?? null,
              messageType: msgType,
              language,
              tone,
              senderName,
            });

            await admin.from("messages").insert({
              owner_id: ownerId,
              lead_id: insertedLead.id,
              message_type: msgType,
              subject: generated.subject,
              message_body: generated.message_body,
              language,
              generation_status: "generated",
              approval_status: "draft",
            });
            summary.draftsGenerated++;
          }

          await admin
            .from("leads")
            .update({ lead_status: "draft_ready", assigned_agent: "ai_writer" })
            .eq("id", insertedLead.id);
        }
      } catch (innerErr) {
        summary.errors.push(
          `${insertedLead.business_name}: ${
            innerErr instanceof Error ? innerErr.message : "Pipeline step failed"
          }`
        );
      }
    }

    // STEP 6A: Process due follow-ups safely (never contact opted-out / suppressed leads)
    const { data: dueFollowups } = await admin
      .from("followups")
      .select("*, leads(*)")
      .eq("owner_id", ownerId)
      .eq("followup_status", "pending")
      .lte("followup_date", new Date().toISOString())
      .limit(15);

    const maxFollowups = Number(settings.max_followups_per_lead ?? 3);
    const hasAiForFollowup =
      (aiProvider === "gemini" && Boolean(process.env.GEMINI_API_KEY)) ||
      (aiProvider === "anthropic" && Boolean(process.env.ANTHROPIC_API_KEY));

    for (const fu of dueFollowups ?? []) {
      const lead = fu.leads;
      if (!lead) continue;

      if (
        lead.lead_status === "do_not_contact" ||
        lead.lead_status === "not_interested" ||
        lead.lead_status === "converted"
      ) {
        await admin
          .from("followups")
          .update({ followup_status: "skipped" })
          .eq("id", fu.id);
        continue;
      }

      if (lead.email) {
        const { data: suppressed } = await admin
          .from("suppression_list")
          .select("id")
          .eq("owner_id", ownerId)
          .eq("email", lead.email.toLowerCase())
          .maybeSingle();

        if (suppressed) {
          await admin
            .from("followups")
            .update({ followup_status: "skipped" })
            .eq("id", fu.id);
          continue;
        }
      }

      const { count: priorFollowupCount } = await admin
        .from("followups")
        .select("id", { count: "exact", head: true })
        .eq("owner_id", ownerId)
        .eq("lead_id", lead.id)
        .eq("followup_status", "completed");

      if ((priorFollowupCount ?? 0) >= maxFollowups) {
        await admin
          .from("followups")
          .update({ followup_status: "skipped" })
          .eq("id", fu.id);
        continue;
      }

      if (hasAiForFollowup) {
        try {
          const generated = await generatePersonalizedMessage({
            provider: aiProvider,
            lead,
            audit: null,
            messageType: "followup_email",
            language,
            tone,
            senderName,
          });
          await admin.from("messages").insert({
            owner_id: ownerId,
            lead_id: lead.id,
            message_type: "followup_email",
            subject: generated.subject,
            message_body: generated.message_body,
            language,
            generation_status: "generated",
            approval_status: "draft",
          });
          await admin
            .from("followups")
            .update({ followup_status: "completed" })
            .eq("id", fu.id);
          summary.followupsProcessed++;
        } catch (fuErr) {
          summary.errors.push(
            `Follow-up (${lead.business_name}): ${
              fuErr instanceof Error ? fuErr.message : "Failed"
            }`
          );
        }
      }
    }

    // STEP 6B: Safe Auto-Send (ONLY when explicitly enabled by owner in Settings)
    if (settings.auto_send_enabled === true) {
      const dailyLimit = Number(settings.daily_send_limit ?? 20);
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);

      const { count: sentToday } = await admin
        .from("email_logs")
        .select("id", { count: "exact", head: true })
        .eq("owner_id", ownerId)
        .eq("sending_status", "sent")
        .gte("sent_at", startOfDay.toISOString());

      let remainingQuota = Math.max(0, dailyLimit - (sentToday ?? 0));

      if (remainingQuota > 0) {
        const { data: approvedMsgs } = await admin
          .from("messages")
          .select("*, leads(*)")
          .eq("owner_id", ownerId)
          .eq("approval_status", "approved")
          .in("message_type", ["cold_email", "followup_email"])
          .limit(remainingQuota);

        for (const msg of approvedMsgs ?? []) {
          if (remainingQuota <= 0) break;
          const lead = msg.leads;
          if (
            !lead ||
            !lead.email ||
            lead.verification_status !== "verified" ||
            lead.lead_status === "do_not_contact" ||
            lead.lead_status === "not_interested"
          ) {
            continue;
          }

          const recipientEmail = lead.email.toLowerCase();
          const { data: suppressed } = await admin
            .from("suppression_list")
            .select("id")
            .eq("owner_id", ownerId)
            .eq("email", recipientEmail)
            .maybeSingle();
          if (suppressed) continue;

          const { data: dupLog } = await admin
            .from("email_logs")
            .select("id")
            .eq("owner_id", ownerId)
            .eq("lead_id", lead.id)
            .eq("subject", msg.subject)
            .eq("sending_status", "sent")
            .maybeSingle();
          if (dupLog) continue;

          try {
            const sent = await sendGmailMessage({
              ownerId,
              to: recipientEmail,
              subject: msg.subject,
              body: msg.message_body,
            });
            await admin.from("email_logs").insert({
              owner_id: ownerId,
              lead_id: lead.id,
              recipient_email: recipientEmail,
              subject: msg.subject,
              email_body: msg.message_body,
              provider_message_id: sent.messageId,
              sending_status: "sent",
              sent_at: new Date().toISOString(),
            });
            await admin
              .from("messages")
              .update({ approval_status: "sent" })
              .eq("id", msg.id);
            await admin.from("conversations").insert({
              owner_id: ownerId,
              lead_id: lead.id,
              email_thread_id: sent.threadId,
              message_content: `Subject: ${msg.subject}\n\n${msg.message_body}`,
              sender_type: "owner",
            });
            summary.autoEmailsSent++;
            remainingQuota--;
          } catch (sendErr) {
            summary.errors.push(
              `Auto-send (${recipientEmail}): ${
                sendErr instanceof Error ? sendErr.message : "Failed"
              }`
            );
          }
        }
      }
    }

    // STEP 6: Sync Gmail Replies into AI Closer (drafts suggested replies, never auto-sends)
    try {
      const syncRes = await syncGmailRepliesForOwner({
        db: admin,
        ownerId,
        aiProvider,
        defaultLanguage: language,
        maxMessages: 15,
      });
      summary.repliesSynced = syncRes.matched;
    } catch (syncErr) {
      // Non-fatal if Gmail OAuth is not connected
      summary.errors.push(
        `Gmail reply sync: ${
          syncErr instanceof Error ? syncErr.message : "Skipped"
        }`
      );
    }

    if (logRow?.id) {
      await admin
        .from("automation_logs")
        .update({
          execution_status: "completed",
          output_summary: summary,
          completed_at: new Date().toISOString(),
        })
        .eq("id", logRow.id);
    }

    return summary;
  } catch (err) {
    const errMsg =
      err instanceof Error ? err.message : "Automation pipeline failed";
    if (logRow?.id) {
      await admin
        .from("automation_logs")
        .update({
          execution_status: "failed",
          error_message: errMsg,
          output_summary: summary,
          completed_at: new Date().toISOString(),
        })
        .eq("id", logRow.id);
    }
    throw err;
  }
}

