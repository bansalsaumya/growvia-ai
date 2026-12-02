import * as cheerio from "cheerio";
import type { VerificationStatus, WebsiteStatus } from "@/types/database";
import { calculateLeadScore } from "@/lib/agents/scoring";

export interface DiscoveredBusiness {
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
}

export function normalizeWebsiteUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const withProtocol = /^https?:\/\//i.test(url.trim())
      ? url.trim()
      : `https://${url.trim()}`;
    const parsed = new URL(withProtocol);
    const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();
    return host || null;
  } catch {
    return null;
  }
}

function extractPublicEmail(html: string): string | null {
  const $ = cheerio.load(html);
  // Check mailto links first
  const mailto = $('a[href^="mailto:"]').first().attr("href");
  if (mailto) {
    const clean = mailto.replace(/^mailto:/i, "").split("?")[0].trim();
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      return clean.toLowerCase();
    }
  }

  // Fallback to visible text email match (exclude common image/asset extensions)
  const text = $("body").text();
  const matches = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g);
  if (matches && matches.length > 0) {
    const valid = matches.find(
      (m) => !/\.(png|jpg|jpeg|gif|svg|webp|css|js)$/i.test(m)
    );
    if (valid) return valid.toLowerCase();
  }
  return null;
}

function extractSocialLinks(html: string): {
  instagram_url: string | null;
  linkedin_url: string | null;
} {
  const $ = cheerio.load(html);
  let instagram_url: string | null = null;
  let linkedin_url: string | null = null;

  $("a[href]").each((_, el) => {
    const href = $(el).attr("href") || "";
    if (!instagram_url && /instagram\.com\/[a-zA-Z0-9._-]+/i.test(href)) {
      instagram_url = href;
    }
    if (!linkedin_url && /linkedin\.com\/(company|in)\/[a-zA-Z0-9._-]+/i.test(href)) {
      linkedin_url = href;
    }
  });

  return { instagram_url, linkedin_url };
}

export async function verifyWebsiteAndExtractPublicInfo(
  websiteUrl: string | null
): Promise<{
  website_status: WebsiteStatus;
  email: string | null;
  instagram_url: string | null;
  linkedin_url: string | null;
}> {
  if (!websiteUrl) {
    return {
      website_status: "no_website",
      email: null,
      instagram_url: null,
      linkedin_url: null,
    };
  }

  const targetUrl = /^https?:\/\//i.test(websiteUrl.trim())
    ? websiteUrl.trim()
    : `https://${websiteUrl.trim()}`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const resp = await fetch(targetUrl, {
      signal: controller.signal,
      headers: {
        "User-Agent": "GrowviaAI-VerificationBot/1.0 (+https://growvia.local)",
      },
      redirect: "follow",
    });
    clearTimeout(timer);

    if (!resp.ok) {
      return {
        website_status: resp.status >= 500 ? "inactive" : "unreachable",
        email: null,
        instagram_url: null,
        linkedin_url: null,
      };
    }

    const contentType = resp.headers.get("content-type") || "";
    if (!contentType.includes("text/html")) {
      return {
        website_status: "active",
        email: null,
        instagram_url: null,
        linkedin_url: null,
      };
    }

    const html = await resp.text();
    const email = extractPublicEmail(html);
    const socials = extractSocialLinks(html);

    return {
      website_status: "active",
      email,
      instagram_url: socials.instagram_url,
      linkedin_url: socials.linkedin_url,
    };
  } catch {
    return {
      website_status: "unreachable",
      email: null,
      instagram_url: null,
      linkedin_url: null,
    };
  }
}

export interface SearchProviderResult {
  title: string;
  link: string;
  snippet: string;
}

/**
 * Configurable Web Search Provider interface.
 * Never assumes a search API is bundled with the AI provider.
 */
export async function searchWebProvider(
  query: string,
  limit = 10
): Promise<{ results: SearchProviderResult[]; configured: boolean; error?: string }> {
  const apiKey = process.env.SEARCH_API_KEY;
  const provider = process.env.SEARCH_API_PROVIDER || "serper";

  if (!apiKey) {
    return {
      results: [],
      configured: false,
      error: "SEARCH_API_KEY is not configured.",
    };
  }

  if (provider === "serper") {
    const resp = await fetch("https://google.serper.dev/search", {
      method: "POST",
      headers: {
        "X-API-KEY": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ q: query, num: Math.min(limit, 20) }),
    });

    if (!resp.ok) {
      return {
        results: [],
        configured: true,
        error: `Serper API returned status ${resp.status}`,
      };
    }

    const data = await resp.json();
    const organic = Array.isArray(data.organic) ? data.organic : [];
    return {
      configured: true,
      results: organic.map((item: { title?: string; link?: string; snippet?: string }) => ({
        title: item.title || "",
        link: item.link || "",
        snippet: item.snippet || "",
      })),
    };
  }

  if (provider === "google_cse") {
    const cx = process.env.GOOGLE_SEARCH_CX;
    if (!cx) {
      return {
        results: [],
        configured: false,
        error: "GOOGLE_SEARCH_CX is required when SEARCH_API_PROVIDER=google_cse.",
      };
    }
    const url = `https://www.googleapis.com/customsearch/v1?key=${encodeURIComponent(
      apiKey
    )}&cx=${encodeURIComponent(cx)}&q=${encodeURIComponent(query)}&num=${Math.min(limit, 10)}`;
    const resp = await fetch(url);
    if (!resp.ok) {
      return {
        results: [],
        configured: true,
        error: `Google Custom Search returned status ${resp.status}`,
      };
    }
    const data = await resp.json();
    const items = Array.isArray(data.items) ? data.items : [];
    return {
      configured: true,
      results: items.map((item: { title?: string; link?: string; snippet?: string }) => ({
        title: item.title || "",
        link: item.link || "",
        snippet: item.snippet || "",
      })),
    };
  }

  return {
    results: [],
    configured: false,
    error: `Unsupported SEARCH_API_PROVIDER: ${provider}`,
  };
}

export interface LeadHunterParams {
  country: string;
  city: string;
  industries: string[];
  customQuery?: string;
  limit: number;
  websiteRequirement: "all" | "with_website" | "without_website";
  minScore: number;
}

/**
 * Discovers real businesses via Google Places API (primary) and verifies public website info.
 * Never fabricates emails, phones, or URLs.
 */
export async function runLeadHunter(
  params: LeadHunterParams
): Promise<{ leads: DiscoveredBusiness[]; errors: string[] }> {
  const placesKey = process.env.GOOGLE_PLACES_API_KEY;
  const searchKey = process.env.SEARCH_API_KEY;

  if (!placesKey && !searchKey) {
    throw new Error(
      "Neither GOOGLE_PLACES_API_KEY nor SEARCH_API_KEY is configured. Please configure at least one discovery API in .env.local or add leads manually."
    );
  }

  const discovered: DiscoveredBusiness[] = [];
  const errors: string[] = [];
  const seenNormalized = new Set<string>();
  const customTrimmed = params.customQuery?.trim() || "";
  const searchTargets = customTrimmed ? [customTrimmed] : params.industries;
  if (searchTargets.length === 0) {
    return { leads: [], errors: ["Please select an industry or enter a custom keyword."] };
  }
  const perIndustry = Math.max(1, Math.ceil(params.limit / searchTargets.length));

  for (const target of searchTargets) {
    if (discovered.length >= params.limit) break;

    const industry = customTrimmed ? params.industries[0] || customTrimmed : target;
    const locationText = params.city
      ? `${params.city}, ${params.country}`
      : params.country;
    const query =
      customTrimmed && /\bin\b/i.test(target)
        ? `${target}${params.country && !target.toLowerCase().includes(params.country.toLowerCase()) ? `, ${params.country}` : ""}`
        : `${target} in ${locationText}`;

    if (placesKey) {
      try {
        const resp = await fetch("https://places.googleapis.com/v1/places:searchText", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": placesKey,
            "X-Goog-FieldMask":
              "places.id,places.displayName,places.formattedAddress,places.nationalPhoneNumber,places.internationalPhoneNumber,places.websiteUri,places.googleMapsUri",
          },
          body: JSON.stringify({
            textQuery: query,
            maxResultCount: Math.min(20, perIndustry * 2),
          }),
        });

        if (!resp.ok) {
          const errText = await resp.text();
          errors.push(`Google Places (${industry}): ${resp.status} ${errText.slice(0, 120)}`);
          continue;
        }

        const json = await resp.json();
        const places = Array.isArray(json.places) ? json.places : [];

        for (const place of places) {
          if (discovered.length >= params.limit) break;

          const businessName: string = place.displayName?.text || "";
          if (!businessName) continue;

          const rawWebsite: string | null = place.websiteUri || null;
          const normalized = normalizeWebsiteUrl(rawWebsite);

          if (params.websiteRequirement === "with_website" && !rawWebsite) continue;
          if (params.websiteRequirement === "without_website" && rawWebsite) continue;

          const dedupKey = normalized || `${businessName.toLowerCase()}::${params.city.toLowerCase()}`;
          if (seenNormalized.has(dedupKey)) continue;
          seenNormalized.add(dedupKey);

          const verification = await verifyWebsiteAndExtractPublicInfo(rawWebsite);
          const phone: string | null =
            place.internationalPhoneNumber || place.nationalPhoneNumber || null;
          const sourceUrl: string =
            place.googleMapsUri || rawWebsite || "https://maps.google.com";

          const verificationStatus: VerificationStatus =
            rawWebsite && verification.website_status === "active" && (phone || verification.email)
              ? "verified"
              : phone || rawWebsite
                ? "partial"
                : "unverified";

          const score = calculateLeadScore({
            industry,
            website_url: rawWebsite,
            website_status: verification.website_status,
            email: verification.email,
            phone,
            source_url: sourceUrl,
          });

          if (score < params.minScore) continue;

          discovered.push({
            business_name: businessName,
            industry,
            country: params.country,
            city: params.city,
            website_url: rawWebsite,
            normalized_website: normalized,
            email: verification.email,
            phone,
            instagram_url: verification.instagram_url,
            linkedin_url: verification.linkedin_url,
            source_url: sourceUrl,
            verification_status: verificationStatus,
            website_status: verification.website_status,
            lead_score: score,
          });
        }
      } catch (err) {
        errors.push(
          `Google Places (${industry}): ${err instanceof Error ? err.message : "Request failed"}`
        );
      }
    } else if (searchKey) {
      const provider = process.env.SEARCH_API_PROVIDER || "serper";
      let usedPlaces = false;

      // Prefer Serper Google Maps Places endpoint for real local businesses (name, phone, website)
      if (provider === "serper") {
        try {
          const placesResp = await fetch("https://google.serper.dev/places", {
            method: "POST",
            headers: {
              "X-API-KEY": searchKey,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              q: query,
              num: Math.min(20, perIndustry * 2),
            }),
          });

          if (placesResp.ok) {
            const pJson = await placesResp.json();
            const places = Array.isArray(pJson.places) ? pJson.places : [];
            if (places.length > 0) {
              usedPlaces = true;
              for (const place of places) {
                if (discovered.length >= params.limit) break;

                const businessName: string = (place.title || "").trim();
                if (!businessName) continue;

                const rawWebsite: string | null = place.website || null;
                const normalized = normalizeWebsiteUrl(rawWebsite);

                if (params.websiteRequirement === "with_website" && !rawWebsite) continue;
                if (params.websiteRequirement === "without_website" && rawWebsite) continue;

                const dedupKey =
                  normalized || `${businessName.toLowerCase()}::${params.city.toLowerCase()}`;
                if (seenNormalized.has(dedupKey)) continue;
                seenNormalized.add(dedupKey);

                const verification = await verifyWebsiteAndExtractPublicInfo(rawWebsite);
                const phone: string | null = place.phoneNumber || null;
                const sourceUrl: string = place.placeId
                  ? `https://www.google.com/maps/place/?q=place_id:${place.placeId}`
                  : rawWebsite ||
                    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                      `${businessName} ${locationText}`
                    )}`;

                const verificationStatus: VerificationStatus =
                  rawWebsite && verification.website_status === "active" && (phone || verification.email)
                    ? "verified"
                    : phone || rawWebsite
                      ? "partial"
                      : "unverified";

                const score = calculateLeadScore({
                  industry,
                  website_url: rawWebsite,
                  website_status: verification.website_status,
                  email: verification.email,
                  phone,
                  source_url: sourceUrl,
                });

                if (score < params.minScore) continue;

                discovered.push({
                  business_name: businessName,
                  industry,
                  country: params.country,
                  city: params.city,
                  website_url: rawWebsite,
                  normalized_website: normalized,
                  email: verification.email,
                  phone,
                  instagram_url: verification.instagram_url,
                  linkedin_url: verification.linkedin_url,
                  source_url: sourceUrl,
                  verification_status: verificationStatus,
                  website_status: verification.website_status,
                  lead_score: score,
                });
              }
            }
          }
        } catch (err) {
          errors.push(
            `Serper Places (${industry}): ${err instanceof Error ? err.message : "Request failed"}`
          );
        }
      }

      if (!usedPlaces) {
        // Fallback to organic web search
        const searchRes = await searchWebProvider(query, perIndustry);
        if (searchRes.error) {
          errors.push(searchRes.error);
          continue;
        }
        for (const item of searchRes.results) {
          if (discovered.length >= params.limit) break;
          const normalized = normalizeWebsiteUrl(item.link);
          if (!normalized || seenNormalized.has(normalized)) continue;
          seenNormalized.add(normalized);

          const verification = await verifyWebsiteAndExtractPublicInfo(item.link);
          const score = calculateLeadScore({
            industry,
            website_url: item.link,
            website_status: verification.website_status,
            email: verification.email,
            phone: null,
            source_url: item.link,
          });

          if (score < params.minScore) continue;

          discovered.push({
            business_name: item.title.split(" - ")[0].split(" | ")[0].trim() || normalized,
            industry,
            country: params.country,
            city: params.city,
            website_url: item.link,
            normalized_website: normalized,
            email: verification.email,
            phone: null,
            instagram_url: verification.instagram_url,
            linkedin_url: verification.linkedin_url,
            source_url: item.link,
            verification_status: verification.website_status === "active" ? "partial" : "unverified",
            website_status: verification.website_status,
            lead_score: score,
          });
        }
      }
    }
  }

  return { leads: discovered, errors };
}

