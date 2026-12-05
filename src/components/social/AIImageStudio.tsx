"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useBrand } from "@/components/BrandContext";
import { StatusBadge } from "@/components/StatusBadge";
import type { MediaAsset } from "@/types/social";
import {
  Sparkles,
  Upload,
  Download,
  RefreshCw,
  Send,
  Wand2,
  AlertTriangle,
  Layers,
  Type,
} from "lucide-react";

interface ProviderStatus {
  gemini: {
    configured: boolean;
    model: string;
    billingNote: string;
    pricingUrl: string;
  };
  openai: {
    configured: boolean;
    model: string;
    billingNote: string;
    pricingUrl: string;
  };
  huggingface?: {
    configured: boolean;
    model: string;
    billingNote: string;
    pricingUrl: string;
  };
  cloudflare?: {
    configured: boolean;
    model: string;
    billingNote: string;
    pricingUrl: string;
  };
  defaultProvider: "gemini" | "openai" | "huggingface" | "cloudflare";
  costPerImageUsd: number | null;
}

function fileToBase64(file: File): Promise<{ mimeType: string; base64: string; name: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const base64 = result.split(",")[1] || "";
      resolve({ mimeType: file.type || "image/png", base64, name: file.name });
    };
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });
}

export function AIImageStudio({ initialPrompt = "" }: { initialPrompt?: string }) {
  const { activeBrand } = useBrand();

  const [status, setStatus] = useState<ProviderStatus | null>(null);
  const [history, setHistory] = useState<MediaAsset[]>([]);
  const [libraryImages, setLibraryImages] = useState<MediaAsset[]>([]);

  const [mode, setMode] = useState<"single" | "carousel">("single");
  const [slideCount, setSlideCount] = useState(4);
  const [provider, setProvider] = useState<
    "gemini" | "openai" | "huggingface" | "cloudflare"
  >("cloudflare");
  const [aspect, setAspect] = useState<"1:1" | "4:5" | "9:16" | "16:9">("1:1");
  const [style, setStyle] = useState<
    "premium" | "minimal" | "pastel" | "corporate" | "industrial" | "realistic"
  >("premium");

  const [prompt, setPrompt] = useState(initialPrompt);
  const [customInstructions, setCustomInstructions] = useState("");
  const [includeLogo, setIncludeLogo] = useState(true);
  const [includeWebsite, setIncludeWebsite] = useState(true);
  const [includeContact, setIncludeContact] = useState(true);

  const [uploadedRefs, setUploadedRefs] = useState<
    Array<{ mimeType: string; base64: string; name: string }>
  >([]);
  const [selectedRefUrls, setSelectedRefUrls] = useState<string[]>([]);

  const [generatedAssets, setGeneratedAssets] = useState<MediaAsset[]>([]);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [editPrompt, setEditPrompt] = useState("");
  const [caption, setCaption] = useState("");
  const [hashtags, setHashtags] = useState("");

  // Optional editable text overlay to fix AI-generated text errors
  const [overlayText, setOverlayText] = useState("");
  const [showOverlayTool, setShowOverlayTool] = useState(false);

  const [generating, setGenerating] = useState(false);
  const [queuing, setQueuing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadStudio = useCallback(async () => {
    if (!activeBrand) return;
    try {
      const [genRes, mediaRes] = await Promise.all([
        fetch(`/api/social/posts/generate?brandId=${encodeURIComponent(activeBrand.id)}`),
        fetch(
          `/api/social/media?brandId=${encodeURIComponent(activeBrand.id)}&assetType=product_photo`
        ),
      ]);
      if (genRes.ok) {
        const gj = await genRes.json();
        setStatus(gj.status ?? null);
        if (gj.status?.defaultProvider) setProvider(gj.status.defaultProvider);
        setHistory(gj.history ?? []);
      }
      if (mediaRes.ok) {
        const mj = await mediaRes.json();
        setLibraryImages(
          (mj.assets ?? []).filter((a: MediaAsset) =>
            a.mime_type.startsWith("image/")
          )
        );
      }
    } catch {
      // ignore
    }
  }, [activeBrand]);

  useEffect(() => {
    loadStudio();
  }, [loadStudio]);

  async function handleRefUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []).slice(0, 3);
    const converted = await Promise.all(files.map(fileToBase64));
    setUploadedRefs((prev) => [...prev, ...converted].slice(0, 3));
  }

  async function runGeneration(reqMode: "single" | "carousel" | "edit") {
    if (!activeBrand) return;
    setGenerating(true);
    setError(null);
    setErrorCode(null);
    setNotice(null);

    try {
      const currentPreview = generatedAssets[activeSlideIdx];
      const res = await fetch("/api/social/posts/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandId: activeBrand.id,
          mode: reqMode,
          provider,
          prompt: prompt.trim(),
          editInstruction: reqMode === "edit" ? editPrompt.trim() : "",
          sourceImageUrl: reqMode === "edit" ? currentPreview?.file_url : "",
          aspect,
          style,
          includeLogo,
          includeWebsite,
          includeContact,
          customInstructions: customInstructions.trim(),
          referenceUrls: selectedRefUrls,
          referenceBase64s: uploadedRefs.map(({ mimeType, base64 }) => ({
            mimeType,
            base64,
          })),
          slideCount,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorCode(json.code || null);
        throw new Error(json.error || "Image generation failed");
      }

      const newAssets: MediaAsset[] = json.assets ?? [];
      setGeneratedAssets(newAssets);
      setActiveSlideIdx(0);
      if (json.caption) setCaption(json.caption);
      if (Array.isArray(json.hashtags)) {
        setHashtags(
          json.hashtags
            .map((h: string) => (h.startsWith("#") ? h : `#${h}`))
            .join(" ")
        );
      }
      if (reqMode === "edit") setEditPrompt("");
      setNotice(
        `Generated ${newAssets.length} image${newAssets.length > 1 ? "s" : ""} with ${json.provider} (${json.model || "image model"}) and saved to Media Library.`
      );
      await loadStudio();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Image generation failed");
    } finally {
      setGenerating(false);
    }
  }

  async function handleDownloadWithOptionalOverlay(asset: MediaAsset) {
    if (!overlayText.trim()) {
      const a = document.createElement("a");
      a.href = asset.file_url;
      a.download = asset.file_name;
      a.target = "_blank";
      a.click();
      return;
    }

    // Apply editable text overlay correction before downloading
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Could not load image for overlay"));
      img.src = asset.file_url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(img, 0, 0);
    ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
    ctx.fillRect(0, canvas.height - 110, canvas.width, 110);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "700 32px Inter, sans-serif";
    ctx.fillText(overlayText.trim(), 40, canvas.height - 45);
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `edited-${asset.file_name}`;
    a.click();
  }

  async function handleSendToQueue() {
    if (!activeBrand || generatedAssets.length === 0) return;
    setQueuing(true);
    setError(null);
    try {
      const res = await fetch("/api/social/posts/drafts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandId: activeBrand.id,
          format: generatedAssets.length > 1 ? "carousel" : aspect === "9:16" ? "story" : "post",
          platform: "instagram",
          title: prompt.slice(0, 80) || "AI Generated Social Post",
          caption: caption || prompt,
          hashtags: hashtags
            .split(/\s+/)
            .map((h) => h.trim())
            .filter(Boolean),
          media_urls: generatedAssets.map((a) => a.file_url),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to send to Review Queue");
      setNotice("Sent generated design(s) to Review & Publishing Queue!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to queue");
    } finally {
      setQueuing(false);
    }
  }

  if (!activeBrand) {
    return (
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 text-sm text-[#64748B]">
        Select or create a client brand in{" "}
        <Link href="/social/brands" className="text-[#3B82F6] underline">
          Client Brands
        </Link>{" "}
        first.
      </div>
    );
  }

  const activePreview = generatedAssets[activeSlideIdx];

  return (
    <div className="space-y-6">
      {/* Real API & Quota Status Banner */}
      {status && (
        <section className="rounded-lg border border-[#E2E8F0] bg-white p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-semibold text-[#1E293B]">
                Image Generation Providers:
              </span>
              <StatusBadge
                label={`Gemini (${status.gemini.model}): ${
                  status.gemini.configured ? "Key Present" : "Not Configured"
                }`}
                variant={status.gemini.configured ? "info" : "warning"}
              />
              <StatusBadge
                label={`OpenAI (${status.openai.model}): ${
                  status.openai.configured ? "Key Present" : "Not Configured"
                }`}
                variant={status.openai.configured ? "info" : "neutral"}
              />
              {status.cloudflare && (
                <StatusBadge
                  label={`Cloudflare FLUX (${status.cloudflare.model.split("/").pop()}): ${
                    status.cloudflare.configured ? "Ready (Free)" : "Not Configured"
                  }`}
                  variant={status.cloudflare.configured ? "success" : "warning"}
                />
              )}
              {status.huggingface && (
                <StatusBadge
                  label={`Hugging Face (${status.huggingface.model.split("/").pop()}): ${
                    status.huggingface.configured ? "Key Present" : "Not Configured"
                  }`}
                  variant={status.huggingface.configured ? "info" : "neutral"}
                />
              )}
            </div>
            <span className="text-[#64748B]">
              Note: Real AI image generation requires active API billing/quota.
            </span>
          </div>
        </section>
      )}

      {error && (
        <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#DC2626]">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-medium">{error}</p>
              {errorCode === "quota_or_billing" && (
                <p className="mt-1 text-xs text-[#991B1B]">
                  Image generation models are paid / quota-gated. Enable billing
                  in{" "}
                  <a
                    href="https://aistudio.google.com/"
                    target="_blank"
                    rel="noreferrer"
                    className="underline"
                  >
                    Google AI Studio
                  </a>{" "}
                  or add <code>OPENAI_API_KEY</code> in Vercel Environment
                  Variables, or use <strong>Manual Canvas Designer</strong> tab
                  for 100% free posts.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {notice && (
        <div className="rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-sm text-[#15803D]">
          {notice}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Left: ChatGPT-style Prompt Studio */}
        <section className="space-y-4 rounded-lg border border-[#E2E8F0] bg-white p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#1E293B]">
              Prompt Studio ({activeBrand.business_name})
            </h2>
            <div className="flex rounded-md border border-[#E2E8F0] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setMode("single")}
                className={`rounded px-2.5 py-1 font-medium ${
                  mode === "single" ? "bg-[#1E3A5F] text-white" : "text-[#64748B]"
                }`}
              >
                Single Post
              </button>
              <button
                type="button"
                onClick={() => setMode("carousel")}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-medium ${
                  mode === "carousel"
                    ? "bg-[#1E3A5F] text-white"
                    : "text-[#64748B]"
                }`}
              >
                <Layers className="h-3 w-3" />
                <span>Carousel</span>
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#1E293B]">
              Describe the post or carousel you want AI to create *
            </label>
            <textarea
              rows={4}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={`e.g. Create a clean industrial Instagram post highlighting ${
                activeBrand.products_services?.[0] || activeBrand.business_name
              } for B2B buyers with realistic material texture.`}
              className="w-full rounded-md border border-[#E2E8F0] p-3 text-sm focus:border-[#3B82F6] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Format</label>
              <select
                value={aspect}
                onChange={(e) =>
                  setAspect(e.target.value as "1:1" | "4:5" | "9:16" | "16:9")
                }
                className="w-full rounded border border-[#E2E8F0] px-2.5 py-1.5 text-xs"
              >
                <option value="1:1">Instagram Square (1:1)</option>
                <option value="4:5">Instagram Portrait (4:5)</option>
                <option value="9:16">Story / Reel Cover (9:16)</option>
                <option value="16:9">Landscape (16:9)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Style</label>
              <select
                value={style}
                onChange={(e) => setStyle(e.target.value as typeof style)}
                className="w-full rounded border border-[#E2E8F0] px-2.5 py-1.5 text-xs"
              >
                <option value="premium">Premium</option>
                <option value="minimal">Minimal</option>
                <option value="pastel">Pastel</option>
                <option value="corporate">Corporate</option>
                <option value="industrial">Industrial</option>
                <option value="realistic">Realistic</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">AI Provider</label>
              <select
                value={provider}
                onChange={(e) =>
                  setProvider(
                    e.target.value as
                      | "gemini"
                      | "openai"
                      | "huggingface"
                      | "cloudflare"
                  )
                }
                className="w-full rounded border border-[#E2E8F0] px-2.5 py-1.5 text-xs"
              >
                <option value="cloudflare">
                  Cloudflare Workers AI FLUX (Free 10k Neurons/day)
                </option>
                <option value="huggingface">Hugging Face FLUX (Credits)</option>
                <option value="gemini">Google Gemini Image (Billing)</option>
                <option value="openai">OpenAI Image API (Paid)</option>
              </select>
            </div>
            {mode === "carousel" && (
              <div>
                <label className="mb-1 block text-xs font-medium">
                  Slides (3–10)
                </label>
                <input
                  type="number"
                  min={3}
                  max={10}
                  value={slideCount}
                  onChange={(e) => setSlideCount(Number(e.target.value))}
                  className="w-full rounded border border-[#E2E8F0] px-2.5 py-1.5 text-xs"
                />
              </div>
            )}
          </div>

          {/* Reference Image Upload & Media Library Picker */}
          <div className="space-y-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#1E293B]">
              <Upload className="h-3.5 w-3.5 text-[#3B82F6]" />
              <span>Upload Product / Reference Photo (optional)</span>
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={handleRefUpload}
                className="hidden"
              />
            </label>
            {uploadedRefs.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {uploadedRefs.map((r, i) => (
                  <span
                    key={i}
                    className="rounded bg-white px-2 py-0.5 text-[11px] border border-[#E2E8F0]"
                  >
                    {r.name}
                  </span>
                ))}
              </div>
            )}
            {libraryImages.length > 0 && (
              <select
                value={selectedRefUrls[0] || ""}
                onChange={(e) =>
                  setSelectedRefUrls(e.target.value ? [e.target.value] : [])
                }
                className="w-full rounded border border-[#E2E8F0] bg-white px-2 py-1 text-xs"
              >
                <option value="">Or pick from Brand Media Library...</option>
                {libraryImages.map((img) => (
                  <option key={img.id} value={img.file_url}>
                    {img.file_name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex flex-wrap gap-3 text-xs">
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={includeLogo}
                onChange={(e) => setIncludeLogo(e.target.checked)}
              />
              <span>Logo / Brand</span>
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={includeWebsite}
                onChange={(e) => setIncludeWebsite(e.target.checked)}
              />
              <span>Website</span>
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={includeContact}
                onChange={(e) => setIncludeContact(e.target.checked)}
              />
              <span>Contact</span>
            </label>
          </div>

          <input
            type="text"
            placeholder="Custom instructions (e.g. matte paper feel, top-left logo)..."
            value={customInstructions}
            onChange={(e) => setCustomInstructions(e.target.value)}
            className="w-full rounded border border-[#E2E8F0] px-3 py-1.5 text-xs"
          />

          <button
            type="button"
            disabled={generating || !prompt.trim()}
            onClick={() => runGeneration(mode)}
            className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#3B82F6] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#2563EB] disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4" />
            <span>
              {generating
                ? mode === "carousel"
                  ? "Generating Carousel..."
                  : "Generating AI Image..."
                : mode === "carousel"
                  ? `Generate ${slideCount}-Slide Carousel`
                  : "Generate Image"}
            </span>
          </button>
        </section>

        {/* Right: Large Preview + AI Edit + Actions */}
        <section className="flex flex-col justify-between space-y-4 rounded-lg border border-[#E2E8F0] bg-white p-5 lg:col-span-3">
          {!activePreview ? (
            <div className="flex min-h-[380px] flex-col items-center justify-center rounded-md border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-6 text-center">
              <Sparkles className="h-8 w-8 text-[#94A3B8]" />
              <p className="mt-2 text-sm font-medium text-[#1E293B]">
                Your AI-generated post will appear here
              </p>
              <p className="mt-1 max-w-md text-xs text-[#64748B]">
                Automatically uses {activeBrand.business_name}&apos;s Brand
                Brain, products, colors, and contact details.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-col items-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activePreview.file_url}
                  alt={activePreview.file_name}
                  className="max-h-[460px] w-auto rounded-md border border-[#E2E8F0] object-contain"
                />
                {generatedAssets.length > 1 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {generatedAssets.map((a, idx) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => setActiveSlideIdx(idx)}
                        className={`rounded border px-2.5 py-1 text-xs font-medium ${
                          idx === activeSlideIdx
                            ? "border-[#3B82F6] bg-[#EFF6FF] text-[#1D4ED8]"
                            : "border-[#E2E8F0] text-[#64748B]"
                        }`}
                      >
                        Slide {idx + 1}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Edit with AI */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={editPrompt}
                  onChange={(e) => setEditPrompt(e.target.value)}
                  placeholder="Edit with AI (e.g. make lighting warmer, simplify text)..."
                  className="flex-1 rounded-md border border-[#E2E8F0] px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  disabled={generating || !editPrompt.trim()}
                  onClick={() => runGeneration("edit")}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#1E3A5F] px-3 py-2 text-xs font-medium text-white hover:bg-[#162D4A] disabled:opacity-50"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  <span>Edit with AI</span>
                </button>
              </div>

              {showOverlayTool && (
                <div className="flex gap-2 rounded border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                  <input
                    type="text"
                    value={overlayText}
                    onChange={(e) => setOverlayText(e.target.value)}
                    placeholder="Optional footer text correction overlay..."
                    className="flex-1 rounded border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs"
                  />
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={generating}
                    onClick={() => runGeneration(mode)}
                    className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] px-3 py-1.5 text-xs font-medium hover:bg-[#F8FAFC]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Regenerate</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowOverlayTool((v) => !v)}
                    className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] px-3 py-1.5 text-xs font-medium hover:bg-[#F8FAFC]"
                  >
                    <Type className="h-3.5 w-3.5" />
                    <span>Fix Text Overlay</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadWithOptionalOverlay(activePreview)}
                    className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] px-3 py-1.5 text-xs font-medium hover:bg-[#F8FAFC]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download</span>
                  </button>
                  {generatedAssets.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        generatedAssets.forEach((a) =>
                          handleDownloadWithOptionalOverlay(a)
                        )
                      }
                      className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] px-3 py-1.5 text-xs font-medium hover:bg-[#F8FAFC]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download All</span>
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  disabled={queuing}
                  onClick={handleSendToQueue}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#16A34A] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#15803D]"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{queuing ? "Queuing..." : "Send to Review Queue"}</span>
                </button>
              </div>
            </>
          )}
        </section>
      </div>

      {/* Generation History */}
      {history.length > 0 && (
        <section className="rounded-lg border border-[#E2E8F0] bg-white p-5">
          <h3 className="text-sm font-semibold text-[#1E293B]">
            Generated Image History ({history.length})
          </h3>
          <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-6 lg:grid-cols-8">
            {history.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setGeneratedAssets([item]);
                  setActiveSlideIdx(0);
                }}
                className="overflow-hidden rounded border border-[#E2E8F0] hover:border-[#3B82F6]"
                title={item.notes || item.file_name}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.file_url}
                  alt={item.file_name}
                  className="h-20 w-full object-cover"
                />
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

