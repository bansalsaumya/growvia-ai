import * as cheerio from "cheerio";
import type { AuditIssue, AuditStatus } from "@/types/database";

export interface WebsiteAuditOutput {
  website_url: string | null;
  performance_score: number | null;
  seo_score: number | null;
  mobile_status: string;
  security_status: string;
  issues: AuditIssue[];
  recommendations: string[];
  audit_status: AuditStatus;
}

async function fetchPageSpeed(
  url: string,
  strategy: "mobile" | "desktop"
): Promise<{
  performance: number | null;
  seo: number | null;
  error?: string;
}> {
  const apiKey = process.env.GOOGLE_PAGESPEED_API_KEY;
  if (!apiKey) {
    return {
      performance: null,
      seo: null,
      error: "GOOGLE_PAGESPEED_API_KEY not configured",
    };
  }

  try {
    const endpoint = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(
      url
    )}&strategy=${strategy}&category=performance&category=seo&key=${encodeURIComponent(
      apiKey
    )}`;
    const resp = await fetch(endpoint, { signal: AbortSignal.timeout(25000) });
    if (!resp.ok) {
      return {
        performance: null,
        seo: null,
        error: `PageSpeed API returned ${resp.status}`,
      };
    }
    const data = await resp.json();
    const perfRaw = data?.lighthouseResult?.categories?.performance?.score;
    const seoRaw = data?.lighthouseResult?.categories?.seo?.score;
    return {
      performance: typeof perfRaw === "number" ? Math.round(perfRaw * 100) : null,
      seo: typeof seoRaw === "number" ? Math.round(seoRaw * 100) : null,
    };
  } catch (err) {
    return {
      performance: null,
      seo: null,
      error: err instanceof Error ? err.message : "PageSpeed request failed",
    };
  }
}

export async function runWebsiteAudit(input: {
  businessName: string;
  industry: string;
  websiteUrl: string | null;
}): Promise<WebsiteAuditOutput> {
  // Case 1: No website exists -> Generate a Website Opportunity Report
  if (!input.websiteUrl) {
    return {
      website_url: null,
      performance_score: null,
      seo_score: null,
      mobile_status: "No website",
      security_status: "No website",
      audit_status: "opportunity_report",
      issues: [
        {
          title: "No Business Website Found",
          description: `${input.businessName} does not currently have a verified website listed.`,
          evidence: "No website URL returned in business discovery / CRM record.",
          severity: "High",
          recommended_solution:
            "Build a fast, mobile-first business website with clear services, inquiry form, WhatsApp contact button, and Google Business Profile integration.",
          suggested_service: "Business Websites",
        },
        {
          title: "Missing Local Search & Conversion Presence",
          description:
            "Without a dedicated website, potential customers searching online cannot review services or submit inquiries directly.",
          evidence: "Verified absence of website URL.",
          severity: "Medium",
          recommended_solution:
            "Launch a conversion-focused landing page paired with Local SEO and Google Business Profile Optimization.",
          suggested_service: "Local SEO",
        },
      ],
      recommendations: [
        `Pitch a starter Business Website package tailored to ${input.industry}.`,
        "Offer Google Business Profile Optimization + Local SEO to capture local search traffic.",
      ],
    };
  }

  const normalizedUrl = /^https?:\/\//i.test(input.websiteUrl)
    ? input.websiteUrl
    : `https://${input.websiteUrl}`;

  // Fetch HTML directly to verify accessibility & inspect real DOM
  let html = "";
  let finalUrl = normalizedUrl;
  let httpStatus = 0;

  try {
    const resp = await fetch(normalizedUrl, {
      redirect: "follow",
      signal: AbortSignal.timeout(12000),
      headers: {
        "User-Agent": "GrowviaAI-WebsiteAuditor/1.0 (+https://growvia.local)",
      },
    });
    httpStatus = resp.status;
    finalUrl = resp.url || normalizedUrl;
    if (!resp.ok) {
      return {
        website_url: finalUrl,
        performance_score: null,
        seo_score: null,
        mobile_status: "unknown",
        security_status: finalUrl.startsWith("https://") ? "HTTPS" : "No HTTPS",
        audit_status: "incomplete",
        issues: [
          {
            title: "Website Returned HTTP Error",
            description: `The website returned HTTP status ${httpStatus} and could not be fully audited.`,
            evidence: `GET ${finalUrl} -> HTTP ${httpStatus}`,
            severity: "High",
            recommended_solution:
              "Check hosting, DNS, and server configuration to restore public access.",
            suggested_service: "Website Development",
          },
        ],
        recommendations: [
          "Audit marked incomplete because the website returned an HTTP error.",
        ],
      };
    }
    html = await resp.text();
  } catch (err) {
    return {
      website_url: normalizedUrl,
      performance_score: null,
      seo_score: null,
      mobile_status: "unknown",
      security_status: "unreachable",
      audit_status: "incomplete",
      issues: [
        {
          title: "Website Unreachable",
          description:
            "Could not connect to the website within the timeout window. Audit marked incomplete.",
          evidence: err instanceof Error ? err.message : "Connection failed",
          severity: "High",
          recommended_solution:
            "Verify domain DNS, SSL certificate, and hosting uptime.",
          suggested_service: "Website Development",
        },
      ],
      recommendations: [
        "Verify the URL is active before running another audit.",
      ],
    };
  }

  const $ = cheerio.load(html);
  const issues: AuditIssue[] = [];
  const recommendations: string[] = [];

  // 1. HTTPS check
  const isHttps = finalUrl.startsWith("https://");
  const securityStatus = isHttps ? "HTTPS Enabled" : "No HTTPS";
  if (!isHttps) {
    issues.push({
      title: "Website Not Using HTTPS",
      description:
        "The website loads over insecure HTTP instead of HTTPS, which triggers browser security warnings and hurts search rankings.",
      evidence: `Final URL after redirects: ${finalUrl}`,
      severity: "High",
      recommended_solution: "Install an SSL/TLS certificate and enforce HTTPS redirects.",
      suggested_service: "Website Development",
    });
  }

  // 2. Mobile viewport check
  const viewport = $('meta[name="viewport"]').attr("content") || "";
  const hasMobileViewport = viewport.toLowerCase().includes("width=device-width");
  if (!hasMobileViewport) {
    issues.push({
      title: "Missing Mobile Viewport Meta Tag",
      description:
        "The page does not declare a responsive viewport meta tag, causing poor display on smartphones.",
      evidence: viewport ? `Found viewport: "${viewport}"` : "No <meta name='viewport'> tag found.",
      severity: "High",
      recommended_solution:
        "Redesign or update layout with responsive CSS and a proper viewport meta tag.",
      suggested_service: "Website Redesign",
    });
  }

  // 3. SEO: Title, Meta Description, H1, Image Alt
  const titleText = $("title").first().text().trim();
  if (!titleText) {
    issues.push({
      title: "Missing Page Title",
      description: "The homepage has no <title> tag, which is critical for search engine rankings.",
      evidence: "<title> element is empty or missing.",
      severity: "High",
      recommended_solution: "Add a clear, keyword-rich page title (50-60 characters).",
      suggested_service: "SEO",
    });
  } else if (titleText.length < 15 || titleText.length > 70) {
    issues.push({
      title: "Suboptimal Page Title Length",
      description: `Page title length is ${titleText.length} characters (recommended 30-60 characters).`,
      evidence: `<title>${titleText}</title>`,
      severity: "Low",
      recommended_solution: "Refine the title tag to clearly state the business and location.",
      suggested_service: "SEO",
    });
  }

  const metaDesc = $('meta[name="description"]').attr("content")?.trim() || "";
  if (!metaDesc) {
    issues.push({
      title: "Missing Meta Description",
      description: "No meta description found; search engines will auto-generate snippets.",
      evidence: "No <meta name='description'> tag present in <head>.",
      severity: "Medium",
      recommended_solution: "Write a compelling 120-155 character meta description with a call to action.",
      suggested_service: "SEO",
    });
  }

  const h1Count = $("h1").length;
  if (h1Count === 0) {
    issues.push({
      title: "Missing Primary Heading (H1)",
      description: "No <h1> heading was found on the homepage.",
      evidence: "0 <h1> elements found in HTML.",
      severity: "Medium",
      recommended_solution: "Add one clear <h1> heading describing the primary service.",
      suggested_service: "SEO",
    });
  }

  const imgs = $("img").toArray();
  const missingAltCount = imgs.filter((img) => !$(img).attr("alt")?.trim()).length;
  if (imgs.length > 0 && missingAltCount > 0) {
    issues.push({
      title: "Images Missing Alt Text",
      description: `${missingAltCount} out of ${imgs.length} images are missing descriptive alt attributes.`,
      evidence: `${missingAltCount}/${imgs.length} <img> elements lack non-empty alt attributes.`,
      severity: missingAltCount > 5 ? "Medium" : "Low",
      recommended_solution: "Add descriptive alt text to all content images for accessibility and SEO.",
      suggested_service: "SEO",
    });
  }

  // 4. Contact info, WhatsApp, Inquiry forms, CTAs
  const hasPhoneLink = $('a[href^="tel:"]').length > 0;
  const hasEmailLink = $('a[href^="mailto:"]').length > 0;
  const hasWhatsApp =
    $('a[href*="wa.me"], a[href*="whatsapp.com"]').length > 0;
  const hasForm = $("form").length > 0;

  if (!hasPhoneLink && !hasEmailLink) {
    issues.push({
      title: "No Clickable Phone or Email Contact Links",
      description:
        "Visitors on mobile cannot tap to call or email directly from the homepage.",
      evidence: "0 tel: links and 0 mailto: links found on homepage.",
      severity: "Medium",
      recommended_solution:
        "Add clickable phone, email, and WhatsApp buttons in the header and contact section.",
      suggested_service: "Website Redesign",
    });
  }

  if (!hasWhatsApp) {
    issues.push({
      title: "No WhatsApp Quick-Inquiry Button",
      description:
        "No WhatsApp chat link was detected, missing fast mobile lead capture.",
      evidence: "No links matching wa.me or whatsapp.com found.",
      severity: "Low",
      recommended_solution:
        "Add a floating or header WhatsApp inquiry button for instant prospect messages.",
      suggested_service: "Landing Page Development",
    });
  }

  if (!hasForm) {
    issues.push({
      title: "No Inquiry or Lead Capture Form on Homepage",
      description:
        "No <form> element was detected on the homepage, making it harder for visitors to request a quote.",
      evidence: "0 <form> elements found on homepage.",
      severity: "Medium",
      recommended_solution:
        "Add a short, high-converting inquiry form above the fold or near the footer.",
      suggested_service: "Landing Page Development",
    });
  }

  // 5. Sample internal links for broken links (up to 4 links, fast timeout)
  const origin = new URL(finalUrl).origin;
  const internalLinks = Array.from(
    new Set(
      $("a[href]")
        .map((_, el) => $(el).attr("href") || "")
        .get()
        .filter((href) => href.startsWith("/") || href.startsWith(origin))
        .map((href) => (href.startsWith("/") ? `${origin}${href}` : href))
    )
  ).slice(0, 4);

  const brokenLinks: string[] = [];
  for (const link of internalLinks) {
    try {
      const r = await fetch(link, {
        method: "HEAD",
        signal: AbortSignal.timeout(4000),
      });
      if (r.status >= 400 && r.status !== 405) {
        brokenLinks.push(`${link} (HTTP ${r.status})`);
      }
    } catch {
      // Ignore transient timeouts on sub-links
    }
  }

  if (brokenLinks.length > 0) {
    issues.push({
      title: "Broken Internal Links Detected",
      description: "One or more sampled internal links returned HTTP error codes.",
      evidence: brokenLinks.join(", "),
      severity: "Medium",
      recommended_solution: "Fix or redirect broken internal URLs to active pages.",
      suggested_service: "Website Redesign",
    });
  }

  // 6. Google PageSpeed Insights API (mobile)
  const psiMobile = await fetchPageSpeed(finalUrl, "mobile");
  if (psiMobile.performance !== null && psiMobile.performance < 60) {
    issues.push({
      title: "Slow Mobile Loading Performance",
      description: `Google PageSpeed Insights scored mobile performance at ${psiMobile.performance}/100.`,
      evidence: `PageSpeed Insights Mobile Performance Score: ${psiMobile.performance}/100`,
      severity: psiMobile.performance < 40 ? "High" : "Medium",
      recommended_solution:
        "Optimize images, reduce render-blocking scripts, enable caching, and modernize frontend assets.",
      suggested_service: "Website Redesign",
    });
  }

  // Compute deterministic heuristic SEO score if PageSpeed SEO score is unavailable
  let computedSeoScore = psiMobile.seo;
  if (computedSeoScore === null) {
    let heuristic = 100;
    if (!titleText) heuristic -= 25;
    if (!metaDesc) heuristic -= 20;
    if (h1Count === 0) heuristic -= 15;
    if (missingAltCount > 0) heuristic -= 10;
    if (!isHttps) heuristic -= 15;
    computedSeoScore = Math.max(0, heuristic);
  }

  const mobileStatus =
    !hasMobileViewport
      ? "Poor (Missing viewport)"
      : psiMobile.performance !== null && psiMobile.performance < 50
        ? "Poor (Slow mobile performance)"
        : "Responsive";

  if (issues.length === 0) {
    recommendations.push(
      "Homepage passed basic technical, SEO, and contact checks. Focus on Local SEO and Digital Marketing growth."
    );
  } else {
    const uniqueServices = Array.from(
      new Set(issues.map((i) => i.suggested_service))
    );
    recommendations.push(
      `Recommended services based on verified findings: ${uniqueServices.join(", ")}.`
    );
    if (psiMobile.error) {
      recommendations.push(`PageSpeed Note: ${psiMobile.error}`);
    }
  }

  return {
    website_url: finalUrl,
    performance_score: psiMobile.performance,
    seo_score: computedSeoScore,
    mobile_status: mobileStatus,
    security_status: securityStatus,
    issues,
    recommendations,
    audit_status: "completed",
  };
}

