import { z } from "zod";
import { generateAIJson, type AIProviderName } from "@/lib/ai/provider";
import { FREELANCE_SERVICES } from "@/lib/constants";
import type { Lead, ReplyCategory } from "@/types/database";

const closerAnalysisSchema = z.object({
  reply_category: z.enum([
    "Interested",
    "Not Interested",
    "Need More Information",
    "Price Concern",
    "Meeting Request",
    "Follow-up Later",
    "Unclear",
  ]),
  objections: z.array(z.string()),
  objection_handling: z.string(),
  recommended_services: z.array(z.string()),
  suggested_reply: z.string().min(10),
  suggested_followup_days: z.number().int().min(1).max(60),
  meeting_agenda: z.string(),
  opted_out: z.boolean(),
});

export type CloserAnalysis = z.infer<typeof closerAnalysisSchema>;

export async function analyzeLeadReply(params: {
  provider: AIProviderName;
  lead: Lead;
  replyContent: string;
  conversationHistory: string[];
}): Promise<CloserAnalysis> {
  const systemPrompt = `You are AI Closer for Saumya Bansal's freelance agency "Growvia".
Available services: ${FREELANCE_SERVICES.join(", ")}.

STRICT RULES:
1. Classify the reply into EXACTLY one of:
   "Interested", "Not Interested", "Need More Information", "Price Concern", "Meeting Request", "Follow-up Later", "Unclear".
2. NEVER promise discounts, fixed prices, delivery dates, Google rankings, or guaranteed sales results.
3. Set "opted_out": true ONLY if the lead explicitly asks not to be contacted again or unsubscribes.
4. Provide practical objection handling, recommended service packages, a polite suggested reply, suggested follow-up days, and a concise discovery call agenda.`;

  const userPrompt = `Lead: ${params.lead.business_name} (${params.lead.industry}, ${params.lead.city}, ${params.lead.country})
Website: ${params.lead.website_url ?? "None"}

Prior Conversation:
${params.conversationHistory.slice(-4).join("\n---\n") || "None"}

Latest Reply from Lead:
${params.replyContent}

Return JSON with keys: reply_category, objections (string[]), objection_handling (string), recommended_services (string[]), suggested_reply (string), suggested_followup_days (number), meeting_agenda (string), opted_out (boolean).`;

  const res = await generateAIJson(
    {
      provider: params.provider,
      systemPrompt,
      userPrompt,
      temperature: 0.3,
      maxTokens: 1400,
    },
    closerAnalysisSchema
  );

  return res.data;
}

const proposalSchema = z.object({
  service_name: z.string().min(1),
  proposal_content: z.string().min(30),
  quoted_price: z.string().min(1),
});

export async function generateCloserProposal(params: {
  provider: AIProviderName;
  lead: Lead;
  serviceName: string;
  notes?: string;
}): Promise<{
  service_name: string;
  proposal_content: string;
  quoted_price: string;
}> {
  const systemPrompt = `You are AI Closer drafting a freelance project proposal for Saumya Bansal (Growvia).
STRICT RULES:
- Do NOT promise guaranteed Google rankings, guaranteed revenue, or unapproved discounts.
- Keep pricing as "To Be Confirmed on Discovery Call" unless a scope range is requested, and clearly mark it as an estimate requiring owner approval.`;

  const userPrompt = `Create a structured project proposal for:
Business: ${params.lead.business_name}
Industry: ${params.lead.industry}
Location: ${params.lead.city}, ${params.lead.country}
Primary Service: ${params.serviceName}
Additional Context: ${params.notes || "Standard business growth scope"}

Return JSON with keys: service_name, proposal_content, quoted_price.`;

  const res = await generateAIJson(
    {
      provider: params.provider,
      systemPrompt,
      userPrompt,
      temperature: 0.4,
      maxTokens: 1500,
    },
    proposalSchema
  );

  return res.data;
}

export function mapReplyCategoryToLeadStatus(
  category: ReplyCategory,
  optedOut: boolean
): Lead["lead_status"] {
  if (optedOut) return "do_not_contact";
  switch (category) {
    case "Interested":
    case "Meeting Request":
      return "interested";
    case "Not Interested":
      return "not_interested";
    default:
      return "replied";
  }
}

