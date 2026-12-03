"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { useBrand } from "@/components/BrandContext";
import type { MediaAsset } from "@/types/social";
import { AIImageStudio } from "@/components/social/AIImageStudio";
import { Download, Send, Plus, Trash2, Sparkles, Sliders } from "lucide-react";

type CanvasFormat = "square" | "portrait" | "story";
type TemplateStyle = "product_showcase" | "educational" | "promotional";

interface SlideData {
  headline: string;
  subheadline: string;
  bodyText: string;
  imageUrl: string;
}

const DIMENSIONS: Record<CanvasFormat, { w: number; h: number; label: string }> = {
  square: { w: 1080, h: 1080, label: "Instagram Square (1080×1080)" },
  portrait: { w: 1080, h: 1350, label: "Instagram Portrait (1080×1350)" },
  story: { w: 1080, h: 1920, label: "Instagram Story (1080×1920)" },
};

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): number {
  const words = text.split(" ");
  let line = "";
  let curY = y;
  for (let n = 0; n < words.length; n++) {
    const testLine = line + words[n] + " ";
    if (ctx.measureText(testLine).width > maxWidth && n > 0) {
      ctx.fillText(line.trim(), x, curY);
      line = words[n] + " ";
      curY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line.trim()) ctx.fillText(line.trim(), x, curY);
  return curY + lineHeight;
}

function PostCreatorInner() {
  const { activeBrand } = useBrand();
  const searchParams = useSearchParams();
  const initialTitle = searchParams.get("title") || "";
  const [studioMode, setStudioMode] = useState<"ai" | "manual">("ai");

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [format, setFormat] = useState<CanvasFormat>("square");
  const [template, setTemplate] = useState<TemplateStyle>("product_showcase");
  const [bgColor, setBgColor] = useState("#F8FAFC");
  const [primaryColor, setPrimaryColor] = useState("#1E3A5F");
  const [accentColor, setAccentColor] = useState("#D97706");
  const [fontSize, setFontSize] = useState(56);
  const [fontFamily, setFontFamily] = useState("Inter, sans-serif");
  const [showContact, setShowContact] = useState(true);

  const [slides, setSlides] = useState<SlideData[]>([
    {
      headline: initialTitle || "Custom Foam & Fabric Lamination",
      subheadline: "Industrial Quality · Custom Thickness",
      bodyText: "Engineered for bag, luggage, automotive, and orthopaedic manufacturers.",
      imageUrl: "",
    },
  ]);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [caption, setCaption] = useState("");
  const [hashtags, setHashtags] = useState("#B2BManufacturing #FoamLamination");
  const [mediaAssets, setMediaAssets] = useState<MediaAsset[]>([]);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!activeBrand) return;
    setPrimaryColor(activeBrand.primary_color || "#1E3A5F");
    setAccentColor(activeBrand.secondary_color || "#D97706");
    setFontFamily(activeBrand.preferred_fonts || "Inter, sans-serif");

    fetch(`/api/social/media?brandId=${encodeURIComponent(activeBrand.id)}`)
      .then((r) => r.json())
      .then((j) => setMediaAssets(j.assets ?? []))
      .catch(() => {});
  }, [activeBrand]);

  const currentSlide = slides[activeSlideIdx] || slides[0];

  const renderCanvas = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { w, h } = DIMENSIONS[format];
    canvas.width = w;
    canvas.height = h;

    // Background
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, w, h);

    // Top brand header bar
    ctx.fillStyle = primaryColor;
    ctx.fillRect(0, 0, w, 120);

    ctx.fillStyle = "#FFFFFF";
    ctx.font = `700 34px ${fontFamily}`;
    ctx.fillText(activeBrand?.business_name || "Growvia Brand", 60, 72);

    // Accent tag
    ctx.fillStyle = accentColor;
    ctx.fillRect(60, 155, 160, 8);

    // Subheadline
    ctx.fillStyle = accentColor;
    ctx.font = `600 28px ${fontFamily}`;
    ctx.fillText(currentSlide.subheadline.toUpperCase(), 60, 215);

    // Headline
    ctx.fillStyle = primaryColor;
    ctx.font = `700 ${fontSize}px ${fontFamily}`;
    const nextY = wrapText(
      ctx,
      currentSlide.headline,
      60,
      290,
      w - 120,
      Math.round(fontSize * 1.2)
    );

    // Body text
    ctx.fillStyle = "#334155";
    ctx.font = `400 32px ${fontFamily}`;
    const afterBodyY = wrapText(ctx, currentSlide.bodyText, 60, nextY + 20, w - 120, 44);

    // Product image box
    const imgBoxY = Math.max(afterBodyY + 30, Math.round(h * 0.45));
    const imgBoxH = h - imgBoxY - 140;
    if (imgBoxH > 120) {
      ctx.fillStyle = "#E2E8F0";
      ctx.fillRect(60, imgBoxY, w - 120, imgBoxH);

      if (currentSlide.imageUrl) {
        try {
          const img = new window.Image();
          img.crossOrigin = "anonymous";
          await new Promise<void>((resolve, reject) => {
            img.onload = () => resolve();
            img.onerror = () => reject();
            img.src = currentSlide.imageUrl;
          });
          const scale = Math.min((w - 120) / img.width, imgBoxH / img.height);
          const drawW = img.width * scale;
          const drawH = img.height * scale;
          ctx.drawImage(
            img,
            60 + (w - 120 - drawW) / 2,
            imgBoxY + (imgBoxH - drawH) / 2,
            drawW,
            drawH
          );
        } catch {
          ctx.fillStyle = "#64748B";
          ctx.font = `500 24px ${fontFamily}`;
          ctx.fillText("Image preview unavailable (CORS)", 90, imgBoxY + 60);
        }
      } else {
        ctx.fillStyle = "#64748B";
        ctx.font = `500 26px ${fontFamily}`;
        ctx.fillText(
          `[${template.replace("_", " ").toUpperCase()} IMAGE AREA]`,
          90,
          imgBoxY + imgBoxH / 2
        );
      }
    }

    // Bottom contact strip
    if (showContact) {
      ctx.fillStyle = primaryColor;
      ctx.fillRect(0, h - 100, w, 100);
      ctx.fillStyle = "#FFFFFF";
      ctx.font = `500 26px ${fontFamily}`;
      const contactLine = [
        activeBrand?.contact_number,
        activeBrand?.website_url,
        activeBrand?.instagram_handle,
      ]
        .filter(Boolean)
        .join("  ·  ");
      ctx.fillText(contactLine || "Contact us for B2B enquiries", 60, h - 42);
    }
  }, [
    format,
    bgColor,
    primaryColor,
    accentColor,
    fontSize,
    fontFamily,
    showContact,
    currentSlide,
    activeBrand,
    template,
  ]);

  useEffect(() => {
    renderCanvas();
  }, [renderCanvas]);

  function updateSlide(patch: Partial<SlideData>) {
    setSlides((prev) =>
      prev.map((s, idx) => (idx === activeSlideIdx ? { ...s, ...patch } : s))
    );
  }

  function exportImage(mime: "image/png" | "image/jpeg") {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL(mime, 0.95);
    const a = document.createElement("a");
    a.href = url;
    a.download = `growvia-post-slide${activeSlideIdx + 1}.${
      mime === "image/png" ? "png" : "jpg"
    }`;
    a.click();
  }

  async function handleSendToReviewQueue() {
    if (!activeBrand) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      // Upload current canvas PNG to Media Library first
      const canvas = canvasRef.current;
      const uploadedUrls: string[] = [];
      if (canvas) {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/png")
        );
        if (blob) {
          const fd = new FormData();
          fd.append("file", blob, `post-${Date.now()}.png`);
          fd.append("brandId", activeBrand.id);
          fd.append("assetType", "generated_image");
          fd.append("folder", "Generated Posts");
          const upRes = await fetch("/api/social/media", {
            method: "POST",
            body: fd,
          });
          if (upRes.ok) {
            const upJson = await upRes.json();
            if (upJson.asset?.file_url) uploadedUrls.push(upJson.asset.file_url);
          }
        }
      }

      const res = await fetch("/api/social/posts/drafts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandId: activeBrand.id,
          format: slides.length > 1 ? "carousel" : format === "story" ? "story" : "post",
          platform: "instagram",
          title: currentSlide.headline,
          caption: caption || `${currentSlide.headline}\n\n${currentSlide.bodyText}`,
          hashtags: hashtags
            .split(/\s+/)
            .map((h) => h.trim())
            .filter(Boolean),
          media_urls: uploadedUrls,
          design_json: { format, template, slides, bgColor, primaryColor, accentColor },
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to queue draft");
      setNotice("Saved design to Media Library & sent to Review Queue!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save draft");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell
      title="AI Post & Image Studio"
      subtitle={
        activeBrand
          ? `Generate real AI social media posts & carousels or design manually for ${activeBrand.business_name}`
          : "Select a brand to design posts"
      }
      actions={
        <div className="flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-white p-1">
          <button
            type="button"
            onClick={() => setStudioMode("ai")}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium ${
              studioMode === "ai"
                ? "bg-[#3B82F6] text-white"
                : "text-[#64748B] hover:bg-[#F8FAFC]"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>AI Image Studio</span>
          </button>
          <button
            type="button"
            onClick={() => setStudioMode("manual")}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium ${
              studioMode === "manual"
                ? "bg-[#1E3A5F] text-white"
                : "text-[#64748B] hover:bg-[#F8FAFC]"
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            <span>Manual Canvas Designer</span>
          </button>
        </div>
      }
    >
      {studioMode === "ai" ? (
        <AIImageStudio initialPrompt={initialTitle} />
      ) : (
        <>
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
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Controls */}
          <div className="space-y-4 rounded-lg border border-[#E2E8F0] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
              <div className="flex items-center gap-1.5">
                {slides.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveSlideIdx(idx)}
                    className={`rounded px-2.5 py-1 text-xs font-medium ${
                      idx === activeSlideIdx
                        ? "bg-[#1E3A5F] text-white"
                        : "bg-[#F8FAFC] text-[#64748B]"
                    }`}
                  >
                    Slide {idx + 1}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setSlides((prev) => [
                      ...prev,
                      {
                        headline: "Slide Title",
                        subheadline: "Key Benefit",
                        bodyText: "Add product details here.",
                        imageUrl: "",
                      },
                    ]);
                    setActiveSlideIdx(slides.length);
                  }}
                  className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] px-2 py-1 text-xs"
                >
                  <Plus className="h-3 w-3" />
                  <span>Add Slide</span>
                </button>
                {slides.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSlides((prev) => prev.filter((_, i) => i !== activeSlideIdx));
                      setActiveSlideIdx(0);
                    }}
                    className="p-1 text-[#DC2626]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium">Canvas Size</label>
                <select
                  value={format}
                  onChange={(e) => setFormat(e.target.value as CanvasFormat)}
                  className="w-full rounded border border-[#E2E8F0] px-2.5 py-1.5 text-xs"
                >
                  {Object.entries(DIMENSIONS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Template</label>
                <select
                  value={template}
                  onChange={(e) => setTemplate(e.target.value as TemplateStyle)}
                  className="w-full rounded border border-[#E2E8F0] px-2.5 py-1.5 text-xs"
                >
                  <option value="product_showcase">Product Showcase</option>
                  <option value="educational">Educational Graphic</option>
                  <option value="promotional">Promotional Graphic</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Headline</label>
                <input
                  type="text"
                  value={currentSlide.headline}
                  onChange={(e) => updateSlide({ headline: e.target.value })}
                  className="w-full rounded border border-[#E2E8F0] px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Subheadline</label>
                <input
                  type="text"
                  value={currentSlide.subheadline}
                  onChange={(e) => updateSlide({ subheadline: e.target.value })}
                  className="w-full rounded border border-[#E2E8F0] px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Body Copy</label>
              <textarea
                rows={2}
                value={currentSlide.bodyText}
                onChange={(e) => updateSlide({ bodyText: e.target.value })}
                className="w-full rounded border border-[#E2E8F0] px-2.5 py-1.5 text-xs"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium">
                  Product Image (from Media Library)
                </label>
                <select
                  value={currentSlide.imageUrl}
                  onChange={(e) => updateSlide({ imageUrl: e.target.value })}
                  className="w-full rounded border border-[#E2E8F0] px-2.5 py-1.5 text-xs"
                >
                  <option value="">None (Template Placeholder)</option>
                  {mediaAssets
                    .filter((a) => a.mime_type.startsWith("image/"))
                    .map((a) => (
                      <option key={a.id} value={a.file_url}>
                        {a.file_name}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">
                  Headline Font Size ({fontSize}px)
                </label>
                <input
                  type="range"
                  min={32}
                  max={84}
                  value={fontSize}
                  onChange={(e) => setFontSize(Number(e.target.value))}
                  className="w-full"
                />
              </div>
              <div className="flex items-center gap-3">
                <label className="text-xs">Bg:</label>
                <input
                  type="color"
                  value={bgColor}
                  onChange={(e) => setBgColor(e.target.value)}
                />
                <label className="text-xs">Primary:</label>
                <input
                  type="color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                />
                <label className="text-xs">Accent:</label>
                <input
                  type="color"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                />
              </div>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={showContact}
                  onChange={(e) => setShowContact(e.target.checked)}
                />
                <span>Include Contact Footer</span>
              </label>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">
                Post Caption &amp; Hashtags (for Review Queue)
              </label>
              <textarea
                rows={3}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Write or paste caption from Idea Studio..."
                className="w-full rounded border border-[#E2E8F0] px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                value={hashtags}
                onChange={(e) => setHashtags(e.target.value)}
                className="mt-2 w-full rounded border border-[#E2E8F0] px-2.5 py-1.5 text-xs"
              />
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={() => exportImage("image/png")}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] px-3 py-2 text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export PNG</span>
              </button>
              <button
                type="button"
                onClick={() => exportImage("image/jpeg")}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] px-3 py-2 text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export JPEG</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSendToReviewQueue}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#3B82F6] px-4 py-2 text-xs font-medium text-white hover:bg-[#2563EB] disabled:opacity-60"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{saving ? "Saving..." : "Send to Review Queue"}</span>
              </button>
            </div>
          </div>

          {/* Live Canvas Preview */}
          <div className="flex flex-col items-center justify-center rounded-lg border border-[#E2E8F0] bg-white p-5">
            <canvas
              ref={canvasRef}
              className="max-h-[560px] w-auto rounded border border-[#E2E8F0] shadow-sm"
            />
            <p className="mt-2 text-xs text-[#64748B]">
              Live {DIMENSIONS[format].w}×{DIMENSIONS[format].h} Canvas Preview (Free
              Template Mode — no paid image API required)
            </p>
          </div>
        </div>
      )}
        </>
      )}
    </AppShell>
  );
}

export default function PostCreatorPage() {
  return (
    <Suspense
      fallback={
        <AppShell title="AI Post & Carousel Creator">
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 text-sm text-[#64748B]">
            Loading Post Creator...
          </div>
        </AppShell>
      }
    >
      <PostCreatorInner />
    </Suspense>
  );
}

