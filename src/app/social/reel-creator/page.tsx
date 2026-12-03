"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { useBrand } from "@/components/BrandContext";
import type { MediaAsset } from "@/types/social";
import { Sparkles, Film, Download, Copy, Send } from "lucide-react";

interface ReelScene {
  id: string;
  scene_order: number;
  duration_seconds: number;
  visual_instruction: string;
  on_screen_text: string;
  voiceover_line: string;
  transition_type: string;
}

interface ReelProject {
  id: string;
  title: string;
  product_name: string;
  duration_seconds: number;
  language: string;
  hook: string;
  full_script: string;
  voiceover_script: string;
  cta: string;
  caption: string;
  hashtags: string[];
  external_prompt: string;
  reel_scenes: ReelScene[];
}

function ReelCreatorInner() {
  const { activeBrand } = useBrand();
  const searchParams = useSearchParams();
  const initialTopic = searchParams.get("topic") || "";

  const [projects, setProjects] = useState<ReelProject[]>([]);
  const [activeProject, setActiveProject] = useState<ReelProject | null>(null);
  const [mediaAssets, setMediaAssets] = useState<MediaAsset[]>([]);

  const [topic, setTopic] = useState(initialTopic);
  const [productName, setProductName] = useState("");
  const [objective, setObjective] = useState("Generate B2B enquiries");
  const [durationSeconds, setDurationSeconds] = useState(30);
  const [language, setLanguage] = useState("en");
  const [renderMode, setRenderMode] = useState<"local_builder" | "external_ai">(
    "local_builder"
  );

  const [generating, setGenerating] = useState(false);
  const [renderingVideo, setRenderingVideo] = useState(false);
  const [renderedVideoUrl, setRenderedVideoUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const loadData = useCallback(async () => {
    if (!activeBrand) return;
    try {
      const [reelsRes, mediaRes] = await Promise.all([
        fetch(`/api/social/reels?brandId=${encodeURIComponent(activeBrand.id)}`),
        fetch(`/api/social/media?brandId=${encodeURIComponent(activeBrand.id)}`),
      ]);
      if (reelsRes.ok) {
        const rj = await reelsRes.json();
        const list = rj.projects ?? [];
        setProjects(list);
        if (list.length > 0 && !activeProject) setActiveProject(list[0]);
      }
      if (mediaRes.ok) {
        const mj = await mediaRes.json();
        setMediaAssets(mj.assets ?? []);
      }
    } catch {
      // ignore
    }
  }, [activeBrand, activeProject]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleGenerateReel(e: React.FormEvent) {
    e.preventDefault();
    if (!activeBrand || !topic.trim()) return;
    setGenerating(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/social/reels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandId: activeBrand.id,
          topic: topic.trim(),
          productName,
          objective,
          durationSeconds,
          language,
          renderMode,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Reel script generation failed");
      setActiveProject(json.project);
      setProjects((prev) => [json.project, ...prev]);
      setNotice("Reel hook, storyboard, voiceover script, and external prompt generated!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reel generation failed");
    } finally {
      setGenerating(false);
    }
  }

  // Mode A: Render actual downloadable 9:16 vertical video in browser Canvas + MediaRecorder
  async function handleRenderLocalVideo() {
    if (!activeBrand || !activeProject || !canvasRef.current) return;
    setRenderingVideo(true);
    setError(null);
    setNotice(null);
    setRenderedVideoUrl(null);

    try {
      const canvas = canvasRef.current;
      canvas.width = 540;
      canvas.height = 960;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas context unavailable");

      const imageAssets = mediaAssets.filter((a) =>
        a.mime_type.startsWith("image/")
      );
      const loadedImages: HTMLImageElement[] = [];
      for (const asset of imageAssets.slice(0, 4)) {
        try {
          const img = new window.Image();
          img.crossOrigin = "anonymous";
          await new Promise<void>((resolve, reject) => {
            img.onload = () => resolve();
            img.onerror = () => reject();
            img.src = asset.file_url;
          });
          loadedImages.push(img);
        } catch {
          // skip CORS-blocked image
        }
      }

      const stream = canvas.captureStream(24);
      const mimeType = MediaRecorder.isTypeSupported("video/mp4")
        ? "video/mp4"
        : "video/webm";
      const recorder = new MediaRecorder(stream, { mimeType });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const scenes = activeProject.reel_scenes?.length
        ? activeProject.reel_scenes
        : [
            {
              id: "1",
              scene_order: 1,
              duration_seconds: 3,
              visual_instruction: activeProject.hook,
              on_screen_text: activeProject.hook,
              voiceover_line: activeProject.hook,
              transition_type: "fade",
            },
          ];

      const primary = activeBrand.primary_color || "#1E3A5F";
      const accent = activeBrand.secondary_color || "#D97706";

      recorder.start();

      // Render each scene at 24fps for ~2.5s preview per scene (fast & reliable in browser)
      for (let sIdx = 0; sIdx < scenes.length; sIdx++) {
        const scene = scenes[sIdx];
        const frames = 48; // 2 seconds per scene
        const bgImg = loadedImages[sIdx % Math.max(1, loadedImages.length)];

        for (let f = 0; f < frames; f++) {
          const progress = f / frames;
          ctx.fillStyle = primary;
          ctx.fillRect(0, 0, canvas.width, canvas.height);

          if (bgImg) {
            const zoom = 1 + progress * 0.12;
            const scale =
              Math.max(canvas.width / bgImg.width, canvas.height / bgImg.height) *
              zoom;
            const dw = bgImg.width * scale;
            const dh = bgImg.height * scale;
            ctx.globalAlpha = 0.45;
            ctx.drawImage(
              bgImg,
              (canvas.width - dw) / 2,
              (canvas.height - dh) / 2,
              dw,
              dh
            );
            ctx.globalAlpha = 1;
          }

          // Top brand badge
          ctx.fillStyle = accent;
          ctx.fillRect(36, 48, 220, 38);
          ctx.fillStyle = "#FFFFFF";
          ctx.font = "700 18px Inter, sans-serif";
          ctx.fillText(activeBrand.business_name.slice(0, 22), 48, 73);

          // On-screen text overlay
          ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
          ctx.fillRect(30, 360, canvas.width - 60, 220);
          ctx.fillStyle = "#FFFFFF";
          ctx.font = "700 26px Inter, sans-serif";
          const words = (scene.on_screen_text || scene.visual_instruction).split(" ");
          let line = "";
          let y = 415;
          for (const w of words) {
            if (ctx.measureText(line + w).width > canvas.width - 100) {
              ctx.fillText(line, 52, y);
              line = w + " ";
              y += 36;
            } else {
              line += w + " ";
            }
          }
          if (line) ctx.fillText(line, 52, y);

          // Contact footer
          ctx.fillStyle = "#FFFFFF";
          ctx.font = "600 18px Inter, sans-serif";
          ctx.fillText(
            activeBrand.contact_number || activeBrand.instagram_handle || "",
            40,
            canvas.height - 48
          );

          await new Promise((r) => setTimeout(r, 40));
        }
      }

      const stopped = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
      });
      recorder.stop();
      const videoBlob = await stopped;
      const objUrl = URL.createObjectURL(videoBlob);
      setRenderedVideoUrl(objUrl);
      setNotice("Vertical 9:16 Reel rendered! Download or send to Review Queue.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reel rendering failed");
    } finally {
      setRenderingVideo(false);
    }
  }

  async function handleSendReelToQueue() {
    if (!activeBrand || !activeProject) return;
    setError(null);
    try {
      const res = await fetch("/api/social/posts/drafts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandId: activeBrand.id,
          format: "reel",
          platform: "instagram",
          title: activeProject.title,
          caption: activeProject.caption,
          hashtags: activeProject.hashtags,
          design_json: { reel_project_id: activeProject.id },
        }),
      });
      if (!res.ok) throw new Error("Failed to send reel to Review Queue");
      setNotice("Reel draft sent to Publishing & Review Queue!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to queue reel");
    }
  }

  return (
    <AppShell
      title="AI Reel Creator"
      subtitle={
        activeBrand
          ? `Storyboard, script, low-cost 9:16 builder & external AI prompts for ${activeBrand.business_name}`
          : "Select a brand to create reels"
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
          {/* Left: Generator Form */}
          <form
            onSubmit={handleGenerateReel}
            className="space-y-3 rounded-lg border border-[#E2E8F0] bg-white p-5"
          >
            <h2 className="text-sm font-semibold text-[#1E293B]">
              1. Reel Brief
            </h2>
            <div>
              <label className="mb-1 block text-xs font-medium">Topic *</label>
              <input
                type="text"
                required
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. How flame lamination bonds foam to school bag fabric"
                className="w-full rounded border border-[#E2E8F0] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Product</label>
              <select
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                className="w-full rounded border border-[#E2E8F0] px-3 py-2 text-xs"
              >
                <option value="">General Brand Reel</option>
                {(activeBrand.products_services ?? []).map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-medium">Duration</label>
                <select
                  value={durationSeconds}
                  onChange={(e) => setDurationSeconds(Number(e.target.value))}
                  className="w-full rounded border border-[#E2E8F0] px-2.5 py-2 text-xs"
                >
                  <option value={15}>15 sec</option>
                  <option value={30}>30 sec</option>
                  <option value={45}>45 sec</option>
                  <option value={60}>60 sec</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Language</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full rounded border border-[#E2E8F0] px-2.5 py-2 text-xs"
                >
                  <option value="en">English</option>
                  <option value="hi">Hindi</option>
                  <option value="hinglish">Hinglish</option>
                  <option value="gu">Gujarati</option>
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Objective</label>
              <input
                type="text"
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                className="w-full rounded border border-[#E2E8F0] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Mode</label>
              <select
                value={renderMode}
                onChange={(e) =>
                  setRenderMode(
                    e.target.value as "local_builder" | "external_ai"
                  )
                }
                className="w-full rounded border border-[#E2E8F0] px-3 py-2 text-xs"
              >
                <option value="local_builder">
                  Mode A: Low-Cost Reel Builder (Free)
                </option>
                <option value="external_ai">
                  Mode B: External AI Video Prompt (Google Flow / Runway)
                </option>
              </select>
            </div>
            <button
              type="submit"
              disabled={generating}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-[#3B82F6] px-4 py-2 text-xs font-medium text-white hover:bg-[#2563EB] disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>
                {generating ? "Generating Script & Scenes..." : "Generate Reel Plan"}
              </span>
            </button>

            {projects.length > 0 && (
              <div className="border-t border-[#E2E8F0] pt-3">
                <p className="mb-1.5 text-xs font-semibold text-[#1E293B]">
                  Saved Reel Projects ({projects.length})
                </p>
                <div className="space-y-1 max-h-40 overflow-y-auto">
                  {projects.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setActiveProject(p)}
                      className={`block w-full truncate rounded px-2.5 py-1.5 text-left text-xs ${
                        activeProject?.id === p.id
                          ? "bg-[#EFF6FF] font-medium text-[#1D4ED8]"
                          : "text-[#475569] hover:bg-[#F8FAFC]"
                      }`}
                    >
                      {p.title} ({p.duration_seconds}s)
                    </button>
                  ))}
                </div>
              </div>
            )}
          </form>

          {/* Right: Storyboard + Video Builder */}
          <div className="space-y-4 lg:col-span-2">
            {!activeProject ? (
              <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 text-sm text-[#64748B]">
                Generate a Reel Plan on the left to view the storyboard, script,
                and 9:16 video renderer.
              </div>
            ) : (
              <>
                <section className="space-y-3 rounded-lg border border-[#E2E8F0] bg-white p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                    <h2 className="text-base font-semibold text-[#1E293B]">
                      {activeProject.title}
                    </h2>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={renderingVideo}
                        onClick={handleRenderLocalVideo}
                        className="inline-flex items-center gap-1.5 rounded-md bg-[#1E3A5F] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#162D4A] disabled:opacity-60"
                      >
                        <Film className="h-3.5 w-3.5" />
                        <span>
                          {renderingVideo
                            ? "Rendering 9:16 Video..."
                            : "Render 9:16 Video (Mode A)"}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={handleSendReelToQueue}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] px-3 py-1.5 text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC]"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>Queue Draft</span>
                      </button>
                    </div>
                  </div>

                  <div className="rounded bg-[#F8FAFC] p-3 text-xs">
                    <p>
                      <strong>Opening Hook:</strong> {activeProject.hook}
                    </p>
                    <p className="mt-1">
                      <strong>Voiceover Script:</strong>{" "}
                      {activeProject.voiceover_script}
                    </p>
                    <p className="mt-1">
                      <strong>CTA:</strong> {activeProject.cta}
                    </p>
                  </div>

                  {/* Scene Storyboard */}
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-[#1E293B]">
                      Scene-by-Scene Storyboard
                    </h3>
                    {(activeProject.reel_scenes ?? []).map((s) => (
                      <div
                        key={s.id}
                        className="rounded border border-[#E2E8F0] p-3 text-xs"
                      >
                        <div className="flex justify-between font-semibold text-[#1E3A5F]">
                          <span>
                            Scene {s.scene_order} ({s.duration_seconds}s ·{" "}
                            {s.transition_type})
                          </span>
                          <span>On-Screen: &quot;{s.on_screen_text}&quot;</span>
                        </div>
                        <p className="mt-1 text-[#475569]">
                          <strong>Visual:</strong> {s.visual_instruction}
                        </p>
                        <p className="mt-0.5 text-[#64748B]">
                          <strong>VO:</strong> {s.voiceover_line}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* Mode B: External Video Prompt */}
                  <div className="rounded-md border border-[#E2E8F0] bg-[#FFFBEB] p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#92400E]">
                        Mode B: Ready-to-Use Prompt (Google Flow / External Video Tools)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          navigator.clipboard.writeText(
                            activeProject.external_prompt
                          )
                        }
                        className="inline-flex items-center gap-1 text-[#92400E] hover:underline"
                      >
                        <Copy className="h-3 w-3" />
                        <span>Copy Prompt</span>
                      </button>
                    </div>
                    <p className="mt-1 text-[#78350F]">
                      {activeProject.external_prompt}
                    </p>
                  </div>
                </section>

                {/* Video Output / Hidden Canvas */}
                <section className="rounded-lg border border-[#E2E8F0] bg-white p-5">
                  <h3 className="text-sm font-semibold text-[#1E293B]">
                    9:16 Video Renderer Preview
                  </h3>
                  <div className="mt-3 flex flex-wrap items-start gap-4">
                    <canvas
                      ref={canvasRef}
                      className="h-64 w-36 rounded border border-[#E2E8F0] bg-[#1E3A5F]"
                    />
                    {renderedVideoUrl && (
                      <div className="space-y-2">
                        <video
                          src={renderedVideoUrl}
                          controls
                          className="h-64 rounded border border-[#E2E8F0]"
                        />
                        <a
                          href={renderedVideoUrl}
                          download={`${activeProject.title.slice(0, 20)}.webm`}
                          className="inline-flex items-center gap-1.5 rounded-md bg-[#16A34A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#15803D]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Download Rendered Reel</span>
                        </a>
                      </div>
                    )}
                  </div>
                </section>
              </>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}

export default function ReelCreatorPage() {
  return (
    <Suspense
      fallback={
        <AppShell title="AI Reel Creator">
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 text-sm text-[#64748B]">
            Loading Reel Creator...
          </div>
        </AppShell>
      }
    >
      <ReelCreatorInner />
    </Suspense>
  );
}
