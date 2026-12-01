"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import type { EmailLog, Message, SuppressionEntry } from "@/types/database";
import { Send, CheckCircle2, Ban } from "lucide-react";

type MessageWithLead = Message & {
  leads?: {
    business_name: string;
    email: string | null;
    lead_status: string;
  } | null;
};

type EmailLogWithLead = EmailLog & {
  leads?: { business_name: string } | null;
};

export default function EmailCenterPage() {
  const [tab, setTab] = useState<
    "draft" | "approved" | "sent" | "failed" | "suppression"
  >("approved");
  const [messages, setMessages] = useState<MessageWithLead[]>([]);
  const [logs, setLogs] = useState<EmailLogWithLead[]>([]);
  const [suppression, setSuppression] = useState<SuppressionEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [suppressEmail, setSuppressEmail] = useState("");

  async function loadData() {
    setLoading(true);
    try {
      const res = await fetch("/api/email/logs");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load email center");
      setMessages(json.messages ?? []);
      setLogs(json.emailLogs ?? []);
      setSuppression(json.suppressionList ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load email center");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  async function handleApprove(id: string) {
    setError(null);
    const res = await fetch(`/api/messages/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ approval_status: "approved" }),
    });
    if (res.ok) {
      await loadData();
    }
  }

  async function handleSend(messageId: string) {
    setSendingId(messageId);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/email/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message_id: messageId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Send failed");
      setNotice("Email sent successfully via Gmail API.");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Send failed");
      await loadData();
    } finally {
      setSendingId(null);
    }
  }

  async function handleAddSuppression(e: React.FormEvent) {
    e.preventDefault();
    if (!suppressEmail) return;
    const res = await fetch("/api/email/logs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: suppressEmail, reason: "manual_opt_out" }),
    });
    if (res.ok) {
      setSuppressEmail("");
      await loadData();
    }
  }

  const draftMessages = messages.filter((m) => m.approval_status === "draft");
  const approvedMessages = messages.filter(
    (m) => m.approval_status === "approved"
  );
  const sentLogs = logs.filter((l) => l.sending_status === "sent");
  const failedLogs = logs.filter(
    (l) => l.sending_status === "failed" || l.sending_status === "blocked"
  );

  return (
    <AppShell
      title="Email Center"
      subtitle="Approve drafts, send authorized emails via Gmail, and manage suppression list"
    >
      {error && (
        <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#DC2626]">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-sm text-[#16A34A]">
          {notice}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#E2E8F0] pb-3">
        {[
          { key: "approved", label: `Approved (${approvedMessages.length})` },
          { key: "draft", label: `Drafts (${draftMessages.length})` },
          { key: "sent", label: `Sent (${sentLogs.length})` },
          { key: "failed", label: `Failed / Blocked (${failedLogs.length})` },
          { key: "suppression", label: `Suppression List (${suppression.length})` },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() =>
              setTab(
                t.key as "draft" | "approved" | "sent" | "failed" | "suppression"
              )
            }
            className={`rounded-md px-3 py-1.5 text-sm font-medium ${
              tab === t.key
                ? "bg-[#1E3A5F] text-white"
                : "border border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#1E293B]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 text-sm text-[#64748B]">
          Loading Email Center...
        </div>
      ) : (
        <>
          {(tab === "approved" || tab === "draft") && (
            <section className="divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0] bg-white">
              {(tab === "approved" ? approvedMessages : draftMessages).length ===
              0 ? (
                <div className="p-6 text-sm text-[#64748B]">
                  No {tab} emails found.
                </div>
              ) : (
                (tab === "approved" ? approvedMessages : draftMessages).map(
                  (msg) => (
                    <div
                      key={msg.id}
                      className="flex flex-wrap items-start justify-between gap-4 p-5"
                    >
                      <div className="max-w-2xl space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[#1E293B]">
                            {msg.leads?.business_name ?? "Lead"}
                          </span>
                          <span className="text-xs text-[#64748B]">
                            ({msg.leads?.email ?? "No verified email"})
                          </span>
                          <StatusBadge label={msg.approval_status} />
                        </div>
                        <p className="text-sm font-medium text-[#1E293B]">
                          {msg.subject}
                        </p>
                        <p className="whitespace-pre-line text-xs text-[#64748B]">
                          {msg.message_body}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        {msg.approval_status === "draft" ? (
                          <button
                            type="button"
                            onClick={() => handleApprove(msg.id)}
                            className="inline-flex items-center gap-1.5 rounded-md bg-[#16A34A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#15803D]"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Approve</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={
                              sendingId === msg.id || !msg.leads?.email
                            }
                            onClick={() => handleSend(msg.id)}
                            className="inline-flex items-center gap-1.5 rounded-md bg-[#3B82F6] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2563EB] disabled:opacity-50"
                          >
                            <Send className="h-3.5 w-3.5" />
                            <span>
                              {sendingId === msg.id
                                ? "Sending..."
                                : "Send via Gmail"}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  )
                )
              )}
            </section>
          )}

          {(tab === "sent" || tab === "failed") && (
            <section className="divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0] bg-white">
              {(tab === "sent" ? sentLogs : failedLogs).length === 0 ? (
                <div className="p-6 text-sm text-[#64748B]">
                  No {tab} email logs.
                </div>
              ) : (
                (tab === "sent" ? sentLogs : failedLogs).map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-wrap items-start justify-between gap-3 p-4"
                  >
                    <div>
                      <p className="text-sm font-medium text-[#1E293B]">
                        {log.leads?.business_name ?? log.recipient_email} —{" "}
                        {log.subject}
                      </p>
                      <p className="text-xs text-[#64748B]">
                        To: {log.recipient_email}
                        {log.sent_at
                          ? ` · Sent ${new Date(log.sent_at).toLocaleString()}`
                          : ""}
                      </p>
                      {log.error_message && (
                        <p className="mt-1 text-xs text-[#DC2626]">
                          Error: {log.error_message}
                        </p>
                      )}
                    </div>
                    <StatusBadge label={log.sending_status} />
                  </div>
                ))
              )}
            </section>
          )}

          {tab === "suppression" && (
            <section className="space-y-4 rounded-lg border border-[#E2E8F0] bg-white p-5">
              <form
                onSubmit={handleAddSuppression}
                className="flex flex-wrap gap-2"
              >
                <input
                  type="email"
                  required
                  placeholder="Opt-out email address..."
                  value={suppressEmail}
                  onChange={(e) => setSuppressEmail(e.target.value)}
                  className="min-w-[260px] flex-1 rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#DC2626] px-4 py-2 text-sm font-medium text-white hover:bg-[#B91C1C]"
                >
                  <Ban className="h-4 w-4" />
                  <span>Add to Suppression List</span>
                </button>
              </form>

              <div className="divide-y divide-[#E2E8F0] rounded-md border border-[#E2E8F0]">
                {suppression.length === 0 ? (
                  <p className="p-4 text-sm text-[#64748B]">
                    No suppressed contacts.
                  </p>
                ) : (
                  suppression.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between px-4 py-2.5 text-sm"
                    >
                      <span className="font-medium text-[#1E293B]">
                        {s.email}
                      </span>
                      <span className="text-xs text-[#64748B]">
                        {s.reason} · {new Date(s.created_at).toLocaleDateString()}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>
          )}
        </>
      )}
    </AppShell>
  );
}

