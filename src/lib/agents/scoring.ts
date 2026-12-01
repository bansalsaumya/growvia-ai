import { TARGET_INDUSTRIES } from "@/lib/constants";
import type { AuditIssue, WebsiteStatus } from "@/types/database";

export interface LeadScoringInput {
  industry: string;
  website_url: string | null;
  website_status: WebsiteStatus;
  email: string | null;
  phone: string | null;
  source_url: string;
  performance_score?: number | null;
  seo_score?: number | null;
  mobile_status?: string | null;
  security_status?: string | null;
  issues?: AuditIssue[];
}

/**
 * Deterministic lead score (0-100) based on verifiable signals and audit findings.
 * Never fabricates issues; only scores based on observed data.
 */
export function calculateLeadScore(input: LeadScoringInput): number {
  let score = 0;

  // 1. Relevant business category (+15)
  const isTargetIndustry = TARGET_INDUSTRIES.some(
    (ind) => ind.toLowerCase() === input.industry.toLowerCase()
  );
  score += isTargetIndustry ? 15 : 8;

  // 2. Publicly verifiable contact info (+15)
  if (input.phone) score += 7;
  if (input.email) score += 8;
  if (input.source_url) score += 5;

  // 3. Website opportunity signals
  if (!input.website_url || input.website_status === "no_website") {
    // High opportunity for Website Development + Business Website + Local SEO
    score += 35;
  } else {
    if (input.website_status === "inactive" || input.website_status === "unreachable") {
      score += 25;
    }

    if (typeof input.performance_score === "number") {
      if (input.performance_score < 50) score += 20;
      else if (input.performance_score < 75) score += 10;
    }

    if (typeof input.seo_score === "number") {
      if (input.seo_score < 60) score += 15;
      else if (input.seo_score < 80) score += 8;
    }

    if (input.mobile_status && input.mobile_status.toLowerCase().includes("poor")) {
      score += 12;
    }

    if (input.security_status && input.security_status.toLowerCase().includes("no https")) {
      score += 10;
    }

    if (input.issues && input.issues.length > 0) {
      const highCount = input.issues.filter((i) => i.severity === "High").length;
      const medCount = input.issues.filter((i) => i.severity === "Medium").length;
      score += Math.min(20, highCount * 6 + medCount * 3);
    }
  }

  return Math.max(0, Math.min(100, Math.round(score)));
}

