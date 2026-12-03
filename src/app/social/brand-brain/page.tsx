"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { useBrand } from "@/components/BrandContext";
import { StatusBadge } from "@/components/StatusBadge";
import type { BrandKnowledge } from "@/types/social";
import { Brain, Sparkles, CheckCircle2, Save } from "lucide-react";

function joinLines(arr?: string[]) {
  return (arr ?? []).join("\n");
}
function splitLines(val: string) {
  return val
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
}

export default function BrandBrainPage() {
  const { activeBrand } = useBrand();
  const [knowledge, setKnowledge] = useState<BrandKnowledge | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [form, setForm] = useState({
    what_business_sells: "",
    who_buys: "",
    pain_points: "",
    buying_motivations: "",
    differentiators: "",
    content_pillars: "",
    brand_tone: "",
    visual_style: "",
    marketing_strategy: "",
    is_approved: false,
  });

  const syncForm = (k: BrandKnowledge | null) => {
    setForm({
      what_business_sells: k?.what_business_sells || "",
      who_buys: k?.who_buys || "",
      pain_points: joinLines(k?.pain_points),
      buying_motivations: joinLines(k?.buying_motivations),
      differentiators: joinLines(k?.differentiators),
      content_pillars: joinLines(k?.content_pillars),
      brand_tone: k?.brand_tone || "",
      visual_style: k?.visual_style || "",
      marketing_strategy: k?.marketing_strategy || "",
      is_approved: Boolean(k?.is_approved),
    });
  };

  const loadBrain = useCallback(async () => {
    if (!activeBrand) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(
        `/api/social/brand-brain?brandId=${encodeURIComponent(activeBrand.id)}`
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load Brand Brain");
      setKnowledge(json.knowledge ?? null);
      syncForm(json.knowledge ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Brand Brain");
    } finally {
      setLoading(false);
    }
  }, [activeBrand]);

  useEffect(() => {
    loadBrain();
  }, [loadBrain]);

  async function handleAnalyze() {
    if (!activeBrand) return;
    setAnalyzing(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/social/brand-brain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brandId: activeBrand.id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Analysis failed");
      setKnowledge(json.knowledge);
      syncForm(json.knowledge);
      setNotice("AI Brand Brain generated from website & brand profile. Review and approve below.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analysis failed");
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleSave(approve: boolean) {
    if (!activeBrand) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/social/brand-brain", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandId: activeBrand.id,
          what_business_sells: form.what_business_sells,
          who_buys: form.who_buys,
          pain_points: splitLines(form.pain_points),
          buying_motivations: splitLines(form.buying_motivations),
          differentiators: splitLines(form.differentiators),
          content_pillars: splitLines(form.content_pillars),
          brand_tone: form.brand_tone,
          visual_style: form.visual_style,
          marketing_strategy: form.marketing_strategy,
          is_approved: approve,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save");
      setKnowledge(json.knowledge);
      syncForm(json.knowledge);
      setNotice(
        approve
          ? "Brand Brain approved and saved for AI content generation!"
          : "Brand Brain changes saved as draft."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell
      title="AI Brand Brain"
      subtitle={
        activeBrand
          ? `Permanent brand knowledge for ${activeBrand.business_name}`
          : "Select a brand to build its AI Brand Brain"
      }
      actions={
        activeBrand && (
          <button
            type="button"
            disabled={analyzing}
            onClick={handleAnalyze}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#3B82F6] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#2563EB] disabled:opacity-60"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>
              {analyzing ? "Analyzing Website & Brand..." : "Analyze Website & Build Brain"}
            </span>
          </button>
        )
      }
    >
      {error && (
        <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#DC2626]">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-sm text-[#15803D]">
          {notice}
        </div>
      )}

      {!activeBrand ? (
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 text-sm text-[#64748B]">
          Select a brand in{" "}
          <Link href="/social/brands" className="text-[#3B82F6] underline">
            Client Brands
          </Link>
          .
        </div>
      ) : loading ? (
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 text-sm text-[#64748B]">
          Loading Brand Brain...
        </div>
      ) : (
        <section className="space-y-5 rounded-lg border border-[#E2E8F0] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
            <div className="flex items-center gap-2">
              <Brain className="h-4 w-4 text-[#3B82F6]" />
              <h2 className="text-base font-semibold text-[#1E293B]">
                Editable Brand Knowledge
              </h2>
            </div>
            <StatusBadge
              label={knowledge?.is_approved ? "Approved" : "Draft / Unapproved"}
              variant={knowledge?.is_approved ? "success" : "warning"}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                What the Business Sells
              </label>
              <textarea
                rows={3}
                value={form.what_business_sells}
                onChange={(e) =>
                  setForm({ ...form, what_business_sells: e.target.value })
                }
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Who Buys Its Products
              </label>
              <textarea
                rows={3}
                value={form.who_buys}
                onChange={(e) => setForm({ ...form, who_buys: e.target.value })}
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Customer Pain Points (one per line)
              </label>
              <textarea
                rows={4}
                value={form.pain_points}
                onChange={(e) => setForm({ ...form, pain_points: e.target.value })}
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Customer Buying Motivations (one per line)
              </label>
              <textarea
                rows={4}
                value={form.buying_motivations}
                onChange={(e) =>
                  setForm({ ...form, buying_motivations: e.target.value })
                }
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Brand Differentiators (one per line)
              </label>
              <textarea
                rows={4}
                value={form.differentiators}
                onChange={(e) =>
                  setForm({ ...form, differentiators: e.target.value })
                }
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Content Pillars (one per line)
              </label>
              <textarea
                rows={4}
                value={form.content_pillars}
                onChange={(e) =>
                  setForm({ ...form, content_pillars: e.target.value })
                }
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Brand Tone
              </label>
              <input
                type="text"
                value={form.brand_tone}
                onChange={(e) => setForm({ ...form, brand_tone: e.target.value })}
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Visual Style
              </label>
              <input
                type="text"
                value={form.visual_style}
                onChange={(e) => setForm({ ...form, visual_style: e.target.value })}
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#1E293B]">
              Recommended Marketing Strategy
            </label>
            <textarea
              rows={3}
              value={form.marketing_strategy}
              onChange={(e) =>
                setForm({ ...form, marketing_strategy: e.target.value })
              }
              className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
            />
          </div>

          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(false)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-medium text-[#1E293B] hover:bg-[#F8FAFC]"
            >
              <Save className="h-4 w-4" />
              <span>Save Draft</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(true)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#16A34A] px-4 py-2 text-sm font-medium text-white hover:bg-[#15803D]"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Approve Brand Knowledge</span>
            </button>
          </div>
        </section>
      )}
    </AppShell>
  );
}
