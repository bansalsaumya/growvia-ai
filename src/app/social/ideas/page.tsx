"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { useBrand } from "@/components/BrandContext";
import type { ContentIdea } from "@/types/social";
import {
  Lightbulb,
  Sparkles,
  Copy,
  Check,
  CalendarPlus,
  Image as ImageIcon,
  Film,
  Trash2,
  Edit2,
} from "lucide-react";

const IDEA_CATEGORIES = [
  "All Categories",
  "Product showcase",
  "Educational content",
  "Manufacturing process",
  "Product applications",
  "Customer problems and solutions",
  "Industry awareness",
  "Frequently asked questions",
  "Product comparisons",
  "Brand awareness",
  "Business enquiries",
  "Festival content",
  "Behind-the-scenes content",
];

export default function IdeaStudioPage() {
  const { activeBrand } = useBrand();
  const router = useRouter();

  const [ideas, setIdeas] = useState<ContentIdea[]>([]);
  const [category, setCategory] = useState("All Categories");
  const [productFocus, setProductFocus] = useState("");
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Caption generator state
  const [captionTopic, setCaptionTopic] = useState("");
  const [captionLang, setCaptionLang] = useState<"en" | "hi" | "hinglish" | "gu">("en");
  const [captionLoading, setCaptionLoading] = useState(false);
  const [variations, setVariations] = useState<
    Array<{ style: string; caption: string; hashtags: string[] }>
  >([]);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  // Edit idea state
  const [editingIdea, setEditingIdea] = useState<ContentIdea | null>(null);

  const loadIdeas = useCallback(async () => {
    if (!activeBrand) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(
        `/api/social/ideas?brandId=${encodeURIComponent(activeBrand.id)}`
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load ideas");
      setIdeas(json.ideas ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load ideas");
    } finally {
      setLoading(false);
    }
  }, [activeBrand]);

  useEffect(() => {
    loadIdeas();
  }, [loadIdeas]);

  async function handleGenerateIdeas() {
    if (!activeBrand) return;
    setGenerating(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/social/ideas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandId: activeBrand.id,
          category: category === "All Categories" ? "" : category,
          productFocus,
          count: 6,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Idea generation failed");
      setIdeas((prev) => [...(json.ideas ?? []), ...prev]);
      setNotice(`Generated ${json.ideas?.length ?? 0} personalized ideas.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Idea generation failed");
    } finally {
      setGenerating(false);
    }
  }

  async function handleSaveIdeaEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingIdea) return;
    try {
      const res = await fetch("/api/social/ideas", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingIdea.id,
          title: editingIdea.title,
          hook: editingIdea.hook,
          caption_suggestion: editingIdea.caption_suggestion,
          cta: editingIdea.cta,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Update failed");
      setIdeas((prev) =>
        prev.map((i) => (i.id === editingIdea.id ? json.idea : i))
      );
      setEditingIdea(null);
      setNotice("Idea updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    }
  }

  async function handleAddToCalendar(idea: ContentIdea) {
    if (!activeBrand) return;
    setError(null);
    try {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const res = await fetch("/api/social/calendar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "single",
          brandId: activeBrand.id,
          idea_id: idea.id,
          title: idea.title,
          topic: idea.hook,
          format:
            idea.recommended_format === "reel" ||
            idea.recommended_format === "carousel" ||
            idea.recommended_format === "story"
              ? idea.recommended_format
              : "post",
          platform: "instagram",
          scheduled_date: tomorrow.toISOString().slice(0, 10),
          scheduled_time: "10:00",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to add to calendar");
      setNotice(`Added "${idea.title}" to Content Calendar.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add to calendar");
    }
  }

  async function handleDeleteIdea(id: string) {
    try {
      await fetch(`/api/social/ideas?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      setIdeas((prev) => prev.filter((i) => i.id !== id));
    } catch {
      // ignore
    }
  }

  async function handleGenerateCaptions(e: React.FormEvent) {
    e.preventDefault();
    if (!activeBrand || !captionTopic.trim()) return;
    setCaptionLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/social/captions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandId: activeBrand.id,
          topic: captionTopic.trim(),
          language: captionLang,
          productName: productFocus,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Caption generation failed");
      setVariations(json.variations ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Caption generation failed");
    } finally {
      setCaptionLoading(false);
    }
  }

  const filteredIdeas =
    category === "All Categories"
      ? ideas
      : ideas.filter((i) => i.category.toLowerCase() === category.toLowerCase());

  return (
    <AppShell
      title="AI Idea Studio & Caption Generator"
      subtitle={
        activeBrand
          ? `Generate ideas and multi-language captions for ${activeBrand.business_name}`
          : "Select a brand to generate ideas"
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
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Left: Idea Studio */}
          <div className="space-y-4 lg:col-span-2">
            <section className="rounded-lg border border-[#E2E8F0] bg-white p-5">
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                    Content Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-xs"
                  >
                    {IDEA_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                    Product Focus (Optional)
                  </label>
                  <select
                    value={productFocus}
                    onChange={(e) => setProductFocus(e.target.value)}
                    className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-xs"
                  >
                    <option value="">All Brand Products</option>
                    {(activeBrand.products_services ?? []).map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    disabled={generating}
                    onClick={handleGenerateIdeas}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-[#3B82F6] px-4 py-2 text-xs font-medium text-white hover:bg-[#2563EB] disabled:opacity-60"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>
                      {generating ? "Generating..." : "Generate New Ideas"}
                    </span>
                  </button>
                </div>
              </div>
            </section>

            {editingIdea && (
              <form
                onSubmit={handleSaveIdeaEdit}
                className="space-y-3 rounded-lg border border-[#BFDBFE] bg-white p-4"
              >
                <h3 className="text-sm font-semibold text-[#1E293B]">
                  Edit Idea
                </h3>
                <input
                  type="text"
                  value={editingIdea.title}
                  onChange={(e) =>
                    setEditingIdea({ ...editingIdea, title: e.target.value })
                  }
                  className="w-full rounded border border-[#E2E8F0] px-3 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={editingIdea.hook}
                  onChange={(e) =>
                    setEditingIdea({ ...editingIdea, hook: e.target.value })
                  }
                  className="w-full rounded border border-[#E2E8F0] px-3 py-1.5 text-xs"
                />
                <textarea
                  rows={2}
                  value={editingIdea.caption_suggestion}
                  onChange={(e) =>
                    setEditingIdea({
                      ...editingIdea,
                      caption_suggestion: e.target.value,
                    })
                  }
                  className="w-full rounded border border-[#E2E8F0] px-3 py-1.5 text-xs"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingIdea(null)}
                    className="rounded border border-[#E2E8F0] px-3 py-1 text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded bg-[#1E3A5F] px-3 py-1 text-xs text-white"
                  >
                    Save Idea
                  </button>
                </div>
              </form>
            )}

            {loading ? (
              <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 text-sm text-[#64748B]">
                Loading ideas...
              </div>
            ) : filteredIdeas.length === 0 ? (
              <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 text-sm text-[#64748B]">
                No ideas yet. Click <strong>Generate New Ideas</strong> above.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredIdeas.map((idea) => (
                  <div
                    key={idea.id}
                    className="rounded-lg border border-[#E2E8F0] bg-white p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span className="rounded bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-medium text-[#1D4ED8]">
                          {idea.category} · {idea.recommended_format.toUpperCase()}
                        </span>
                        <h3 className="mt-1.5 text-sm font-semibold text-[#1E293B]">
                          {idea.title}
                        </h3>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setEditingIdea(idea)}
                          className="rounded p-1 text-[#64748B] hover:bg-[#F8FAFC]"
                          title="Edit Idea"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteIdea(idea.id)}
                          className="rounded p-1 text-[#64748B] hover:bg-[#FEF2F2] hover:text-[#DC2626]"
                          title="Delete Idea"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <p className="mt-2 text-xs text-[#1E293B]">
                      <strong>Hook:</strong> {idea.hook}
                    </p>
                    <p className="mt-1 text-xs text-[#475569]">
                      <strong>Visual:</strong> {idea.visual_concept}
                    </p>
                    <p className="mt-1 text-xs text-[#475569]">
                      <strong>CTA:</strong> {idea.cta} ·{" "}
                      <span className="text-[#64748B]">
                        Why: {idea.reason}
                      </span>
                    </p>

                    <div className="mt-3 flex flex-wrap gap-2 border-t border-[#E2E8F0] pt-2.5">
                      <button
                        type="button"
                        onClick={() => setCaptionTopic(idea.title)}
                        className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] px-2.5 py-1 text-[11px] font-medium text-[#1E293B] hover:bg-[#F8FAFC]"
                      >
                        <Lightbulb className="h-3 w-3 text-[#3B82F6]" />
                        <span>Captions</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddToCalendar(idea)}
                        className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] px-2.5 py-1 text-[11px] font-medium text-[#1E293B] hover:bg-[#F8FAFC]"
                      >
                        <CalendarPlus className="h-3 w-3 text-[#16A34A]" />
                        <span>Add to Calendar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          router.push(
                            `/social/post-creator?title=${encodeURIComponent(idea.title)}`
                          )
                        }
                        className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] px-2.5 py-1 text-[11px] font-medium text-[#1E293B] hover:bg-[#F8FAFC]"
                      >
                        <ImageIcon className="h-3 w-3 text-[#1E3A5F]" />
                        <span>Create Post</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          router.push(
                            `/social/reel-creator?topic=${encodeURIComponent(idea.title)}`
                          )
                        }
                        className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] px-2.5 py-1 text-[11px] font-medium text-[#1E293B] hover:bg-[#F8FAFC]"
                      >
                        <Film className="h-3 w-3 text-[#D97706]" />
                        <span>Create Reel</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right: Multi-Language Caption & Hashtag Generator */}
          <aside className="space-y-4">
            <section className="rounded-lg border border-[#E2E8F0] bg-white p-5">
              <h2 className="text-sm font-semibold text-[#1E293B]">
                AI Caption &amp; Hashtag Generator
              </h2>
              <form onSubmit={handleGenerateCaptions} className="mt-3 space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                    Topic or Post Title
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={captionTopic}
                    onChange={(e) => setCaptionTopic(e.target.value)}
                    placeholder="e.g. Why flame laminated foam lasts longer in school bags"
                    className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                    Language
                  </label>
                  <select
                    value={captionLang}
                    onChange={(e) =>
                      setCaptionLang(
                        e.target.value as "en" | "hi" | "hinglish" | "gu"
                      )
                    }
                    className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-xs"
                  >
                    <option value="en">English</option>
                    <option value="hi">Hindi</option>
                    <option value="hinglish">Hinglish</option>
                    <option value="gu">Gujarati</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={captionLoading}
                  className="w-full rounded-md bg-[#1E3A5F] px-3 py-2 text-xs font-medium text-white hover:bg-[#162D4A] disabled:opacity-60"
                >
                  {captionLoading
                    ? "Generating Captions..."
                    : "Generate 3 Caption Variations"}
                </button>
              </form>

              {variations.length > 0 && (
                <div className="mt-4 space-y-3">
                  {variations.map((v, idx) => {
                    const fullText = `${v.caption}\n\n${v.hashtags
                      .map((h) => (h.startsWith("#") ? h : `#${h}`))
                      .join(" ")}`;
                    return (
                      <div
                        key={idx}
                        className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-[#1E3A5F]">
                            {v.style}
                          </span>
                          <button
                            type="button"
                            onClick={async () => {
                              await navigator.clipboard.writeText(fullText);
                              setCopiedIdx(idx);
                              setTimeout(() => setCopiedIdx(null), 1500);
                            }}
                            className="inline-flex items-center gap-1 text-[11px] text-[#3B82F6] hover:underline"
                          >
                            {copiedIdx === idx ? (
                              <>
                                <Check className="h-3 w-3" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                        <p className="mt-1.5 whitespace-pre-wrap text-[#1E293B]">
                          {fullText}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </aside>
        </div>
      )}
    </AppShell>
  );
}
