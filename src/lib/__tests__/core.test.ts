import { describe, it, expect } from "vitest";
import { calculateLeadScore } from "@/lib/agents/scoring";
import { normalizeWebsiteUrl } from "@/lib/agents/lead-hunter";
import { mapReplyCategoryToLeadStatus } from "@/lib/agents/closer";
import { getIntegrationConfigStatus } from "@/lib/env";
import {
  encryptToken,
  decryptToken,
  signOAuthState,
  verifyOAuthState,
} from "@/lib/social/crypto";
import { AAROHI_STARTER_BRAND } from "@/lib/social/starter-brand";
import { getImageProviderStatus } from "@/lib/social/image-gen";
import { buildBrandAwareImagePrompt } from "@/lib/social/image-prompt";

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

describe("Social Media Manager Crypto & Starter Brand", () => {
  it("encrypts/decrypts tokens and verifies signed OAuth state", () => {
    process.env.SOCIAL_TOKEN_ENCRYPTION_KEY = "unit-test-secret-key-32-chars!!";
    const encrypted = encryptToken("meta_token_123");
    expect(encrypted).not.toContain("meta_token_123");
    expect(decryptToken(encrypted)).toBe("meta_token_123");

    const state = signOAuthState({ ownerId: "u1", brandId: "b1" });
    const verified = verifyOAuthState(state);
    expect(verified?.ownerId).toBe("u1");
    expect(verified?.brandId).toBe("b1");
    expect(verifyOAuthState(`${state}tamper`)).toBeNull();
  });

  it("provides Aarohi Enterprise starter brand with 10 products", () => {
    expect(AAROHI_STARTER_BRAND.business_name).toBe("Aarohi Enterprise");
    expect(AAROHI_STARTER_BRAND.products_services.length).toBe(10);
  });

  it("builds brand-aware image prompts preserving accurate contact details and returns provider status", () => {
    const status = getImageProviderStatus();
    expect(typeof status.gemini.configured).toBe("boolean");
    expect(typeof status.openai.configured).toBe("boolean");

    const prompt = buildBrandAwareImagePrompt({
      brand: {
        ...AAROHI_STARTER_BRAND,
        id: "b1",
        owner_id: "u1",
        reference_assets_json: [],
        is_active: true,
        created_at: "",
        updated_at: "",
      },
      knowledge: null,
      userPrompt: "Showcase flame laminated foam fabric",
      style: "industrial",
      includeLogo: true,
      includeWebsite: true,
      includeContact: true,
      hasReferences: true,
    });
    expect(prompt).toContain("Aarohi Enterprise");
    expect(prompt).toContain("+91 8000833222");
    expect(prompt).toContain("https://aarohifoamlamination.com");
    expect(prompt).toContain("Preserve the actual appearance");
  });
});

