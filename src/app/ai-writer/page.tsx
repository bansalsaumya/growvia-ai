"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import type { Lead, Message, MessageTone, MessageType } from "@/types/database";
import { PenTool, Copy, Check, CheckCircle2, MessageCircle } from "lucide-react";

const MESSAGE_TYPES: Array<{ value: MessageType; label: string }> = [
  { value: "cold_email", label: "Cold Email" },
  { value: "whatsapp", label: "WhatsApp Message" },
  { value: "linkedin", label: "LinkedIn Connection Message" },
  { value: "followup_email", label: "Follow-up Email" },
  { value: "followup_message", label: "Follow-up Message" },
  { value: "website_proposal", label: "Website Improvement Proposal" },
  { value: "service_recommendation", label: "Service Recommendation" },
  { value: "project_proposal", label: "Project Proposal" },
  { value: "quotation", label: "Professional Quotation" },
  { value: "meeting_request", label: "Meeting Request" },
];

export default function AIWriterPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [leadId, setLeadId] = useState("");
  const [messageType, setMessageType] = useState<MessageType>("cold_email");
  const [language, setLanguage] = useState<"en" | "hi">("en");
  const [tone, setTone] = useState<MessageTone>("professional");

  const [subject, setSubject] = useState("");
  const [bodyText, setBodyText] = useState("");
  const [activeMessage, setActiveMessage] = useState<Message | null>(null);

  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function loadAll() {
    const [lRes, mRes] = await Promise.all([
      fetch("/api/leads"),
      fetch("/api/agents/writer"),
    ]);
    if (lRes.ok) {
      const lJson = await lRes.json();
      setLeads(lJson.leads ?? []);
    }
    if (mRes.ok) {
      const mJson = await mRes.json();
      setMessages(mJson.messages ?? []);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (!leadId) {
      setError("Please select a lead first.");
      return;
    }
    setGenerating(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/agents/writer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lead_id: leadId,
          message_type: messageType,
          language,
          tone,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Generation failed");
      setActiveMessage(json.message);
      setSubject(json.message.subject);
      setBodyText(json.message.message_body);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate message");
    } finally {
      setGenerating(false);
    }
  }

  async function updateDraft(approve: boolean) {
    if (!activeMessage) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/messages/${activeMessage.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject,
          message_body: bodyText,
          approval_status: approve ? "approved" : "draft",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Update failed");
      setActiveMessage(json.message);
      setNotice(
        approve
          ? "Message approved and ready in Email Center."
          : "Draft saved."
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save draft");
    } finally {
      setSaving(false);
    }
  }

  function handleCopy() {
    navigator.clipboard.writeText(
      subject ? `Subject: ${subject}\n\n${bodyText}` : bodyText
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <AppShell
      title="AI Writer"
      subtitle="Generate personalized outreach, follow-ups, and proposals grounded in real audit findings"
    >
      <form
        onSubmit={handleGenerate}
        className="rounded-lg border border-[#E2E8F0] bg-white p-5"
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#1E293B]">
              Select Lead
            </label>
            <select
              value={leadId}
              onChange={(e) => setLeadId(e.target.value)}
              className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
            >
              <option value="">-- Choose a lead --</option>
              {leads.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.business_name} ({l.industry})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#1E293B]">
              Message Type
            </label>
            <select
              value={messageType}
              onChange={(e) => setMessageType(e.target.value as MessageType)}
              className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
            >
              {MESSAGE_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#1E293B]">
              Language
            </label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as "en" | "hi")}
              className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
            >
              <option value="en">English</option>
              <option value="hi">Hindi</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#1E293B]">
              Writing Style
            </label>
            <select
              value={tone}
              onChange={(e) => setTone(e.target.value as MessageTone)}
              className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
            >
              <option value="professional">Professional</option>
              <option value="friendly">Friendly</option>
              <option value="short_direct">Short &amp; Direct</option>
              <option value="international">International Business</option>
            </select>
          </div>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={generating}
            className="inline-flex items-center gap-2 rounded-md bg-[#3B82F6] px-4 py-2 text-sm font-medium text-white hover:bg-[#2563EB] disabled:opacity-60"
          >
            <PenTool className="h-4 w-4" />
            <span>{generating ? "Generating..." : "Generate Message"}</span>
          </button>
        </div>
      </form>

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

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Editor */}
        <section className="rounded-lg border border-[#E2E8F0] bg-white p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#1E293B]">
              Message Editor
            </h2>
            {activeMessage && (
              <StatusBadge label={activeMessage.approval_status} />
            )}
          </div>

          <div className="mt-4 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Subject
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Generated subject will appear here..."
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Message Body
              </label>
              <textarea
                rows={12}
                value={bodyText}
                onChange={(e) => setBodyText(e.target.value)}
                placeholder="Select a lead and click Generate Message..."
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  disabled={!bodyText}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-3 py-1.5 text-sm font-medium text-[#1E293B] hover:bg-[#F8FAFC] disabled:opacity-50"
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-[#16A34A]" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                  <span>{copied ? "Copied" : "Copy"}</span>
                </button>

                {bodyText && (
                  <a
                    href={(() => {
                      const targetLeadId = activeMessage?.lead_id || leadId;
                      const lead = leads.find((l) => l.id === targetLeadId);
                      const digits = (lead?.phone || "").replace(/\D/g, "");
                      const encoded = encodeURIComponent(bodyText);
                      return digits
                        ? `https://wa.me/${digits}?text=${encoded}`
                        : `https://wa.me/?text=${encoded}`;
                    })()}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-1.5 text-sm font-medium text-[#16A34A] hover:bg-[#DCFCE7]"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>Open in WhatsApp</span>
                  </a>
                )}
              </div>

              {activeMessage && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => updateDraft(false)}
                    className="rounded-md border border-[#E2E8F0] bg-white px-3 py-1.5 text-sm font-medium text-[#1E293B] hover:bg-[#F8FAFC]"
                  >
                    Save Draft
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => updateDraft(true)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#16A34A] px-3.5 py-1.5 text-sm font-medium text-white hover:bg-[#15803D]"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Approve Draft</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Saved Messages List */}
        <section className="rounded-lg border border-[#E2E8F0] bg-white">
          <div className="border-b border-[#E2E8F0] px-4 py-3">
            <h2 className="text-sm font-semibold text-[#1E293B]">
              Saved Drafts &amp; Messages ({messages.length})
            </h2>
          </div>
          {messages.length === 0 ? (
            <div className="p-4 text-sm text-[#64748B]">
              No messages generated yet.
            </div>
          ) : (
            <div className="max-h-[480px] divide-y divide-[#E2E8F0] overflow-y-auto">
              {messages.map((m) => (
                <div
                  key={m.id}
                  onClick={() => {
                    setActiveMessage(m);
                    setSubject(m.subject);
                    setBodyText(m.message_body);
                  }}
                  className={`cursor-pointer p-3.5 hover:bg-[#F8FAFC] ${
                    activeMessage?.id === m.id ? "bg-[#EFF6FF]" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium capitalize text-[#1E293B]">
                      {m.message_type.replace(/_/g, " ")} ({m.language})
                    </span>
                    <StatusBadge label={m.approval_status} />
                  </div>
                  <p className="mt-1 truncate text-xs text-[#64748B]">
                    {m.subject || m.message_body}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}

