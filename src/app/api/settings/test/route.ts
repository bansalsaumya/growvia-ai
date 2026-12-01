import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { generateAIText } from "@/lib/ai/provider";
import { z } from "zod";

const testSchema = z.object({
  integration: z.enum([
    "supabase",
    "gemini",
    "anthropic",
    "google_places",
    "google_pagespeed",
    "search_api",
  ]),
});

export async function POST(req: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = testSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid integration name" }, { status: 400 });
    }

    const { integration } = parsed.data;

    if (integration === "supabase") {
      const { error } = await supabase.from("profiles").select("id").limit(1);
      if (error) {
        return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
      }
      return NextResponse.json({ ok: true, message: "Supabase database connection verified." });
    }

    if (integration === "gemini") {
      const res = await generateAIText({
        provider: "gemini",
        systemPrompt: "Reply with OK.",
        userPrompt: "Health check.",
        maxTokens: 16,
        maxRetries: 0,
      });
      return NextResponse.json({
        ok: true,
        message: `Gemini API connected (${res.model}).`,
      });
    }

    if (integration === "anthropic") {
      const res = await generateAIText({
        provider: "anthropic",
        systemPrompt: "Reply with OK.",
        userPrompt: "Health check.",
        maxTokens: 16,
        maxRetries: 0,
      });
      return NextResponse.json({
        ok: true,
        message: `Anthropic Claude API connected (${res.model}).`,
      });
    }

    if (integration === "google_places") {
      const key = process.env.GOOGLE_PLACES_API_KEY;
      if (!key) {
        return NextResponse.json(
          { ok: false, error: "GOOGLE_PLACES_API_KEY is not configured." },
          { status: 400 }
        );
      }
      const resp = await fetch("https://places.googleapis.com/v1/places:searchText", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": key,
          "X-Goog-FieldMask": "places.displayName",
        },
        body: JSON.stringify({ textQuery: "cafe in New Delhi", maxResultCount: 1 }),
      });
      if (!resp.ok) {
        const text = await resp.text();
        return NextResponse.json(
          { ok: false, error: `Google Places API error (${resp.status}): ${text.slice(0, 200)}` },
          { status: 400 }
        );
      }
      return NextResponse.json({ ok: true, message: "Google Places API connected." });
    }

    if (integration === "google_pagespeed") {
      const key = process.env.GOOGLE_PAGESPEED_API_KEY;
      if (!key) {
        return NextResponse.json(
          { ok: false, error: "GOOGLE_PAGESPEED_API_KEY is not configured." },
          { status: 400 }
        );
      }
      const url = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=https://example.com&strategy=mobile&category=performance&key=${encodeURIComponent(key)}`;
      const resp = await fetch(url);
      if (!resp.ok) {
        const text = await resp.text();
        return NextResponse.json(
          { ok: false, error: `PageSpeed API error (${resp.status}): ${text.slice(0, 200)}` },
          { status: 400 }
        );
      }
      return NextResponse.json({ ok: true, message: "Google PageSpeed Insights API connected." });
    }

    if (integration === "search_api") {
      const key = process.env.SEARCH_API_KEY;
      const provider = process.env.SEARCH_API_PROVIDER || "serper";
      if (!key) {
        return NextResponse.json(
          { ok: false, error: "SEARCH_API_KEY is not configured." },
          { status: 400 }
        );
      }
      if (provider === "serper") {
        const resp = await fetch("https://google.serper.dev/search", {
          method: "POST",
          headers: {
            "X-API-KEY": key,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ q: "example.com", num: 1 }),
        });
        if (!resp.ok) {
          return NextResponse.json(
            { ok: false, error: `Serper Search API error (${resp.status})` },
            { status: 400 }
          );
        }
        return NextResponse.json({ ok: true, message: "Serper Search API connected." });
      }
      return NextResponse.json(
        { ok: false, error: `Unsupported SEARCH_API_PROVIDER: ${provider}` },
        { status: 400 }
      );
    }

    return NextResponse.json({ ok: false, error: "Unknown integration" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Test failed" },
      { status: 500 }
    );
  }
}

