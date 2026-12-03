"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { useBrand } from "@/components/BrandContext";
import { StatusBadge } from "@/components/StatusBadge";
import { RefreshCw, Send, MessageSquare } from "lucide-react";

interface SocialCommentRow {
  id: string;
  platform: string;
  author_username: string;
  comment_text: string;
  category: string;
  suggested_reply: string;
  reply_status: string;
  created_at: string;
}

interface SocialEnquiryRow {
  id: string;
  lead_id: string | null;
  source_platform: string;
  author_handle: string;
  enquiry_message: string;
  followup_status: string;
  captured_at: string;
}

export default function CommentsAndEnquiriesPage() {
  const { activeBrand } = useBrand();
  const [comments, setComments] = useState<SocialCommentRow[]>([]);
  const [enquiries, setEnquiries] = useState<SocialEnquiryRow[]>([]);
  const [replyEdits, setReplyEdits] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!activeBrand) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(
        `/api/social/comments?brandId=${encodeURIComponent(activeBrand.id)}`
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load comments");
      setComments(json.comments ?? []);
      setEnquiries(json.enquiries ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load comments");
    } finally {
      setLoading(false);
    }
  }, [activeBrand]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleSync() {
    if (!activeBrand) return;
    setSyncing(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/social/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync", brandId: activeBrand.id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Sync failed");
      setNotice(
        `Synced ${json.synced} new comments · Captured ${json.enquiriesCaptured} business enquiries into CRM.`
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  }

  async function handleSendReply(comment: SocialCommentRow) {
    if (!activeBrand) return;
    const text = replyEdits[comment.id] ?? comment.suggested_reply;
    if (!text.trim()) return;
    setError(null);
    try {
      const res = await fetch("/api/social/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reply",
          brandId: activeBrand.id,
          commentId: comment.id,
          replyText: text.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Reply failed");
      setNotice("Approved reply posted via Meta Graph API.");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reply failed");
    }
  }

  return (
    <AppShell
      title="Comments & Business Enquiries"
      subtitle={
        activeBrand
          ? `AI comment classification, reply approvals & CRM lead capture for ${activeBrand.business_name}`
          : "Select a brand to manage comments"
      }
      actions={
        activeBrand && (
          <button
            type="button"
            disabled={syncing}
            onClick={handleSync}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#3B82F6] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#2563EB] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
            <span>{syncing ? "Syncing..." : "Sync Comments"}</span>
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
          Loading comments and enquiries...
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-3 lg:col-span-2">
            <section className="rounded-lg border border-[#E2E8F0] bg-white p-5">
              <h2 className="text-base font-semibold text-[#1E293B]">
                Comments ({comments.length})
              </h2>
              {comments.length === 0 ? (
                <p className="mt-2 text-sm text-[#64748B]">
                  No comments synced yet. Connect Instagram in Connected Accounts
                  and click Sync Comments.
                </p>
              ) : (
                <div className="mt-3 space-y-3">
                  {comments.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-md border border-[#E2E8F0] p-4 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#1E293B]">
                          @{c.author_username || "user"}
                        </span>
                        <div className="flex items-center gap-2">
                          <StatusBadge
                            label={c.category.replace(/_/g, " ")}
                            variant="info"
                          />
                          <StatusBadge
                            label={c.reply_status}
                            variant={c.reply_status === "sent" ? "success" : "warning"}
                          />
                        </div>
                      </div>
                      <p className="mt-1.5 text-[#1E293B]">{c.comment_text}</p>

                      <div className="mt-3 space-y-2 border-t border-[#E2E8F0] pt-2">
                        <textarea
                          rows={2}
                          value={replyEdits[c.id] ?? c.suggested_reply}
                          onChange={(e) =>
                            setReplyEdits((prev) => ({
                              ...prev,
                              [c.id]: e.target.value,
                            }))
                          }
                          className="w-full rounded border border-[#E2E8F0] px-2.5 py-1.5 text-xs"
                        />
                        {c.reply_status !== "sent" && (
                          <button
                            type="button"
                            onClick={() => handleSendReply(c)}
                            className="inline-flex items-center gap-1 rounded bg-[#1E3A5F] px-3 py-1 text-xs font-medium text-white hover:bg-[#162D4A]"
                          >
                            <Send className="h-3 w-3" />
                            <span>Approve &amp; Send Reply</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          <aside className="rounded-lg border border-[#E2E8F0] bg-white p-5">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-[#16A34A]" />
              <h2 className="text-base font-semibold text-[#1E293B]">
                Captured Enquiries ({enquiries.length})
              </h2>
            </div>
            {enquiries.length === 0 ? (
              <p className="mt-2 text-xs text-[#64748B]">
                Genuine product/price enquiries are automatically added here and
                to Growvia Leads CRM.
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {enquiries.map((e) => (
                  <div
                    key={e.id}
                    className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs"
                  >
                    <p className="font-semibold text-[#1E293B]">
                      {e.author_handle}
                    </p>
                    <p className="mt-1 text-[#475569]">{e.enquiry_message}</p>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#64748B]">
                      <span>{new Date(e.captured_at).toLocaleDateString()}</span>
                      <Link href="/leads" className="text-[#3B82F6] hover:underline">
                        Open in CRM
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </aside>
        </div>
      )}
    </AppShell>
  );
}
