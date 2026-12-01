import { z } from "zod";
import { generateAIJson, type AIProviderName } from "@/lib/ai/provider";
import { FREELANCE_SERVICES } from "@/lib/constants";
import type { Audit, Lead, MessageTone, MessageType } from "@/types/database";

const writerResponseSchema = z.object({
  subject: z.string().min(1),
  message_body: z.string().min(10),
});

const TONE_DESCRIPTIONS: Record<MessageTone, string> = {
  professional: "Polite, clear, consultative, and business-appropriate.",
  friendly: "Warm, approachable, conversational, yet respectful.",
  short_direct: "Concise, punchy, under 120 words, straight to the point.",
  international:
    "Polished global B2B tone suitable for US/UK/UAE/international clients.",
};

export async function generatePersonalizedMessage(params: {
  provider: AIProviderName;
  lead: Lead;
  audit: Audit | null;
  messageType: MessageType;
  language: "en" | "hi";
  tone: MessageTone;
  senderName: string;
}): Promise<{ subject: string; message_body: string }> {
  const { provider, lead, audit, messageType, language, tone, senderName } = params;

  const auditContext = audit
    ? {
        audit_status: audit.audit_status,
        performance_score: audit.performance_score,
        seo_score: audit.seo_score,
        mobile_status: audit.mobile_status,
        security_status: audit.security_status,
        top_issues: audit.issues.slice(0, 4).map((i) => ({
          title: i.title,
          evidence: i.evidence,
          severity: i.severity,
          suggested_service: i.suggested_service,
        })),
        recommendations: audit.recommendations,
      }
    : "No website audit has been run yet. Base outreach only on verified business details without inventing website problems.";

  const systemPrompt = `You are AI Writer for ${senderName}'s freelance agency "Growvia".
Available services: ${FREELANCE_SERVICES.join(", ")}.

STRICT RULES:
1. Only reference facts present in the provided business record and audit findings.
2. NEVER invent website issues, traffic numbers, or contact details.
3. NEVER promise guaranteed Google rankings, guaranteed sales, unapproved discounts, fixed prices, or fixed delivery dates.
4. Write in ${language === "hi" ? "Hindi (natural Devanagari script or polite business Hindi)" : "English"}.
5. Tone: ${TONE_DESCRIPTIONS[tone]}
6. Return JSON with keys "subject" and "message_body". For WhatsApp/LinkedIn/short messages, still include a short descriptive subject label in "subject".`;

  const userPrompt = `Generate a "${messageType}" message for:
Business Name: ${lead.business_name}
Industry: ${lead.industry}
Location: ${lead.city ? `${lead.city}, ` : ""}${lead.country}
Website: ${lead.website_url ?? "Not Found (No website listed)"}
Website Status: ${lead.website_status}

Verified Audit Findings:
${JSON.stringify(auditContext, null, 2)}

Make the message specific to ${lead.business_name} and end with a low-pressure call to action (e.g., asking if they'd like a brief walkthrough or 10-minute call).`;

  const result = await generateAIJson(
    {
      provider,
      systemPrompt,
      userPrompt,
      temperature: 0.5,
      maxTokens: 1200,
    },
    writerResponseSchema
  );

  return result.data;
}

