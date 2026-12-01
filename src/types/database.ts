export type VerificationStatus = "verified" | "partial" | "unverified";
export type WebsiteStatus =
  | "active"
  | "inactive"
  | "no_website"
  | "unreachable"
  | "unknown";

export type LeadStatus =
  | "new"
  | "audited"
  | "draft_ready"
  | "contacted"
  | "replied"
  | "interested"
  | "meeting_booked"
  | "proposal_sent"
  | "converted"
  | "not_interested"
  | "do_not_contact";

export type AuditStatus =
  | "pending"
  | "completed"
  | "incomplete"
  | "opportunity_report"
  | "failed";

export type AuditSeverity = "Low" | "Medium" | "High";

export interface AuditIssue {
  title: string;
  description: string;
  evidence: string;
  severity: AuditSeverity;
  recommended_solution: string;
  suggested_service: string;
}

export type MessageType =
  | "cold_email"
  | "whatsapp"
  | "linkedin"
  | "followup_email"
  | "followup_message"
  | "website_proposal"
  | "service_recommendation"
  | "project_proposal"
  | "quotation"
  | "meeting_request"
  | "suggested_reply";

export type MessageTone =
  | "professional"
  | "friendly"
  | "short_direct"
  | "international";

export type ReplyCategory =
  | "Interested"
  | "Not Interested"
  | "Need More Information"
  | "Price Concern"
  | "Meeting Request"
  | "Follow-up Later"
  | "Unclear";

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  created_at: string;
}

export interface Lead {
  id: string;
  owner_id: string;
  business_name: string;
  industry: string;
  country: string;
  city: string;
  website_url: string | null;
  normalized_website: string | null;
  email: string | null;
  phone: string | null;
  instagram_url: string | null;
  linkedin_url: string | null;
  source_url: string;
  verification_status: VerificationStatus;
  website_status: WebsiteStatus;
  lead_score: number;
  lead_status: LeadStatus;
  assigned_agent: string;
  notes: string;
  discovered_at: string;
  updated_at: string;
}

export interface Audit {
  id: string;
  owner_id: string;
  lead_id: string;
  website_url: string | null;
  performance_score: number | null;
  seo_score: number | null;
  mobile_status: string;
  security_status: string;
  issues: AuditIssue[];
  recommendations: string[];
  audit_status: AuditStatus;
  created_at: string;
}

export interface Message {
  id: string;
  owner_id: string;
  lead_id: string;
  message_type: MessageType;
  subject: string;
  message_body: string;
  language: "en" | "hi";
  generation_status: "pending" | "generated" | "failed";
  approval_status: "draft" | "approved" | "sent" | "rejected";
  created_at: string;
}

export interface EmailLog {
  id: string;
  owner_id: string;
  lead_id: string;
  recipient_email: string;
  subject: string;
  email_body: string;
  provider_message_id: string | null;
  sending_status: "queued" | "sent" | "failed" | "blocked";
  sent_at: string | null;
  error_message: string | null;
}

export interface Conversation {
  id: string;
  owner_id: string;
  lead_id: string;
  email_thread_id: string | null;
  message_content: string;
  sender_type: "owner" | "lead" | "system";
  reply_category: ReplyCategory | null;
  created_at: string;
}

export interface Followup {
  id: string;
  owner_id: string;
  lead_id: string;
  followup_date: string;
  followup_type: string;
  followup_status: "pending" | "completed" | "cancelled" | "skipped";
  notes: string;
  created_at: string;
}

export interface Proposal {
  id: string;
  owner_id: string;
  lead_id: string;
  service_name: string;
  proposal_content: string;
  quoted_price: string;
  proposal_status: "draft" | "approved" | "sent" | "accepted" | "declined";
  created_at: string;
}

export interface Meeting {
  id: string;
  owner_id: string;
  lead_id: string;
  calendar_event_id: string | null;
  meeting_date: string;
  meeting_status: "proposed" | "confirmed" | "completed" | "cancelled";
  meeting_notes: string;
}

export interface AutomationLog {
  id: string;
  owner_id: string;
  workflow_name: string;
  agent_name: string;
  execution_status: "running" | "completed" | "failed" | "paused" | "cancelled";
  input_summary: Record<string, unknown>;
  output_summary: Record<string, unknown>;
  error_message: string | null;
  started_at: string;
  completed_at: string | null;
}

export interface SuppressionEntry {
  id: string;
  owner_id: string;
  email: string;
  reason: string;
  created_at: string;
}

