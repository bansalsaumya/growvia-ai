import { describe, it, expect } from "vitest";
import { calculateLeadScore } from "@/lib/agents/scoring";
import { normalizeWebsiteUrl } from "@/lib/agents/lead-hunter";
import { mapReplyCategoryToLeadStatus } from "@/lib/agents/closer";
import { getIntegrationConfigStatus } from "@/lib/env";

describe("Lead Scoring Engine", () => {
  it("scores a business with no website higher for Website Development opportunity", () => {
    const score = calculateLeadScore({
      industry: "Real Estate",
      website_url: null,
      website_status: "no_website",
      email: "info@example.com",
      phone: "+91-9876543210",
      source_url: "https://maps.google.com",
    });
    expect(score).toBeGreaterThanOrEqual(60);
    expect(score).toBeLessThanOrEqual(100);
  });

  it("increases score when website has poor performance and missing HTTPS", () => {
    const score = calculateLeadScore({
      industry: "Hotels & PGs",
      website_url: "http://hotel.example.com",
      website_status: "active",
      email: null,
      phone: "+91-9999999999",
      source_url: "http://hotel.example.com",
      performance_score: 35,
      seo_score: 50,
      mobile_status: "Poor (Missing viewport)",
      security_status: "No HTTPS",
    });
    expect(score).toBeGreaterThanOrEqual(70);
    expect(score).toBeLessThanOrEqual(100);
  });
});

describe("URL Normalization & Deduplication", () => {
  it("normalizes protocol and www prefix consistently", () => {
    expect(normalizeWebsiteUrl("https://www.Example.com/contact")).toBe(
      "example.com"
    );
    expect(normalizeWebsiteUrl("http://example.com")).toBe("example.com");
    expect(normalizeWebsiteUrl(null)).toBeNull();
  });
});

describe("AI Closer Reply Status Mapping", () => {
  it("maps Interested to interested and opt-out to do_not_contact", () => {
    expect(mapReplyCategoryToLeadStatus("Interested", false)).toBe("interested");
    expect(mapReplyCategoryToLeadStatus("Not Interested", true)).toBe(
      "do_not_contact"
    );
    expect(mapReplyCategoryToLeadStatus("Price Concern", false)).toBe("replied");
  });
});

describe("Environment Config Status", () => {
  it("returns boolean flags without exposing secrets", () => {
    const status = getIntegrationConfigStatus();
    expect(typeof status.supabase).toBe("boolean");
    expect(typeof status.gemini).toBe("boolean");
    expect(typeof status.anthropic).toBe("boolean");
  });
});

