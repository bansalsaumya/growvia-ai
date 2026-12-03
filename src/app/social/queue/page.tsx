"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { useBrand } from "@/components/BrandContext";
import { StatusBadge } from "@/components/StatusBadge";
import type { ContentDraft } from "@/types/social";
import { CheckCircle2, XCircle, Send, Clock, RotateCcw, ExternalLink } from "lucide-react";

interface PublishingJobRow {
  id: string;
  draft_id: string;
  platform: "instagram" | "facebook";
  scheduled_for: string;
  timezone: string;
  job_status: string;
  attempts: number;
  published_url: string | null;
  error_message: string | null;
  content_drafts?: { title: string; format: string } | null;
}

export default function PublishingQueuePage() {
  const { activeBrand } = useBrand();
  const [drafts, setDrafts] = useState<ContentDraft[]>([]);
  const [jobs, setJobs] = useState<PublishingJobRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [scheduleTimeByDraft, setScheduleTimeByDraft] = useState<Record<string, string>>({});
  const [editingCaptionId, setEditingCaptionId] = useState<string | null>(null);
  const [captionEdit, setCaptionEdit] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    if (!activeBrand) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(
        `/api/social/queue?brandId=${encodeURIComponent(activeBrand.id)}`
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load queue");
      setDrafts(json.drafts ?? []);
      setJobs(json.jobs ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load queue");
    } finally {
      setLoading(false);
    }
  }, [activeBrand]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  async function updateDraft(id: string, updates: Partial<ContentDraft>) {
    setBusyId(id);
    setError(null);
    try {
      const res = await fetch("/api/social/posts/drafts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...updates }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Update failed");
      setDrafts((prev) => prev.map((d) => (d.id === id ? json.draft : d)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusyId(null);
    }
  }

  async function handleQueueAction(
    action: "schedule" | "publish_now" | "retry",
    payload: { draftId?: string; jobId?: string; platform?: string; scheduledFor?: string }
  ) {
    if (!activeBrand) return;
    setBusyId(payload.draftId || payload.jobId || null);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/social/queue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, brandId: activeBrand.id, ...payload }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Queue action failed");
      setNotice(
        action === "publish_now" || action === "retry"
          ? "Published successfully!"
          : "Scheduled in publishing queue (Asia/Kolkata)."
      );
      await loadQueue();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Queue action failed");
      await loadQueue();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <AppShell
      title="Review & Publishing Queue"
      subtitle={
        activeBrand
          ? `Approve, schedule, and publish content for ${activeBrand.business_name} (Asia/Kolkata)`
          : "Select a brand to manage publishing queue"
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
          Loading review queue...
        </div>
      ) : (
        <>
          {/* Review Queue */}
          <section className="space-y-3 rounded-lg border border-[#E2E8F0] bg-white p-5">
            <h2 className="text-base font-semibold text-[#1E293B]">
              Content Review Queue ({drafts.length})
            </h2>
            <p className="text-xs text-[#64748B]">
              All AI-generated content enters review by default. Unapproved drafts
              cannot be published.
            </p>

            {drafts.length === 0 ? (
              <p className="text-sm text-[#64748B]">
                No content drafts yet. Create one in{" "}
                <Link
                  href="/social/post-creator"
                  className="text-[#3B82F6] underline"
                >
                  Post Creator
                </Link>{" "}
                or{" "}
                <Link
                  href="/social/reel-creator"
                  className="text-[#3B82F6] underline"
                >
                  Reel Creator
                </Link>
                .
              </p>
            ) : (
              <div className="space-y-3">
                {drafts.map((d) => (
                  <div
                    key={d.id}
                    className="rounded-md border border-[#E2E8F0] p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[#1E293B]">
                            {d.title}
                          </span>
                          <StatusBadge label={d.format.toUpperCase()} variant="info" />
                          <StatusBadge
                            label={d.approval_status.replace(/_/g, " ")}
                            variant={
                              d.approval_status === "approved" ||
                              d.approval_status === "published"
                                ? "success"
                                : d.approval_status === "rejected" ||
                                    d.approval_status === "failed"
                                  ? "error"
                                  : "warning"
                            }
                          />
                        </div>
                        <p className="mt-1 text-xs text-[#64748B]">
                          Platform: {d.platform} · Created{" "}
                          {new Date(d.created_at).toLocaleString()}
                        </p>
                      </div>

                      {d.media_urls?.[0] && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={d.media_urls[0]}
                          alt={d.title}
                          className="h-16 w-16 rounded border border-[#E2E8F0] object-cover"
                        />
                      )}
                    </div>

                    {editingCaptionId === d.id ? (
                      <div className="mt-3 space-y-2">
                        <textarea
                          rows={3}
                          value={captionEdit}
                          onChange={(e) => setCaptionEdit(e.target.value)}
                          className="w-full rounded border border-[#E2E8F0] px-3 py-2 text-xs"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await updateDraft(d.id, { caption: captionEdit });
                              setEditingCaptionId(null);
                            }}
                            className="rounded bg-[#1E3A5F] px-3 py-1 text-xs text-white"
                          >
                            Save Caption
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingCaptionId(null)}
                            className="rounded border border-[#E2E8F0] px-3 py-1 text-xs"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-2 whitespace-pre-wrap text-xs text-[#475569]">
                        {d.caption || "No caption"}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#E2E8F0] pt-3">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCaptionId(d.id);
                          setCaptionEdit(d.caption);
                        }}
                        className="rounded border border-[#E2E8F0] px-2.5 py-1 text-xs text-[#1E293B] hover:bg-[#F8FAFC]"
                      >
                        Edit Caption
                      </button>

                      {d.approval_status !== "approved" &&
                        d.approval_status !== "published" && (
                          <button
                            type="button"
                            disabled={busyId === d.id}
                            onClick={() =>
                              updateDraft(d.id, { approval_status: "approved" })
                            }
                            className="inline-flex items-center gap-1 rounded bg-[#16A34A] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#15803D]"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Approve</span>
                          </button>
                        )}

                      {d.approval_status !== "rejected" &&
                        d.approval_status !== "published" && (
                          <button
                            type="button"
                            disabled={busyId === d.id}
                            onClick={() =>
                              updateDraft(d.id, { approval_status: "rejected" })
                            }
                            className="inline-flex items-center gap-1 rounded border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-1 text-xs font-medium text-[#DC2626]"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>Reject</span>
                          </button>
                        )}

                      {d.approval_status === "approved" && (
                        <>
                          <input
                            type="datetime-local"
                            value={scheduleTimeByDraft[d.id] || ""}
                            onChange={(e) =>
                              setScheduleTimeByDraft((prev) => ({
                                ...prev,
                                [d.id]: e.target.value,
                              }))
                            }
                            className="rounded border border-[#E2E8F0] px-2 py-1 text-xs"
                          />
                          <button
                            type="button"
                            disabled={busyId === d.id}
                            onClick={() =>
                              handleQueueAction("schedule", {
                                draftId: d.id,
                                platform:
                                  d.platform === "facebook" ? "facebook" : "instagram",
                                scheduledFor: scheduleTimeByDraft[d.id],
                              })
                            }
                            className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC]"
                          >
                            <Clock className="h-3.5 w-3.5 text-[#3B82F6]" />
                            <span>Schedule</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyId === d.id}
                            onClick={() =>
                              handleQueueAction("publish_now", {
                                draftId: d.id,
                                platform:
                                  d.platform === "facebook" ? "facebook" : "instagram",
                              })
                            }
                            className="inline-flex items-center gap-1 rounded bg-[#3B82F6] px-3 py-1 text-xs font-medium text-white hover:bg-[#2563EB]"
                          >
                            <Send className="h-3.5 w-3.5" />
                            <span>Publish Now</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Publishing Jobs Log */}
          <section className="rounded-lg border border-[#E2E8F0] bg-white p-5">
            <h2 className="text-base font-semibold text-[#1E293B]">
              Publishing Jobs ({jobs.length})
            </h2>
            {jobs.length === 0 ? (
              <p className="mt-2 text-sm text-[#64748B]">
                No scheduled or published jobs yet.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-[#E2E8F0]">
                {jobs.map((job) => (
                  <div
                    key={job.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-[#1E293B]">
                        {job.content_drafts?.title || "Draft"} ({job.platform})
                      </p>
                      <p className="text-[#64748B]">
                        Scheduled: {new Date(job.scheduled_for).toLocaleString()} (
                        {job.timezone}) · Attempts: {job.attempts}
                      </p>
                      {job.error_message && (
                        <p className="mt-0.5 text-[#DC2626]">{job.error_message}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge
                        label={job.job_status}
                        variant={
                          job.job_status === "published"
                            ? "success"
                            : job.job_status === "failed"
                              ? "error"
                              : "warning"
                        }
                      />
                      {job.published_url && (
                        <a
                          href={job.published_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[#3B82F6] hover:underline"
                        >
                          <span>Post</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      {job.job_status === "failed" && (
                        <button
                          type="button"
                          onClick={() =>
                            handleQueueAction("retry", { jobId: job.id })
                          }
                          className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] px-2 py-1 text-xs"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>Retry</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </AppShell>
  );
}
