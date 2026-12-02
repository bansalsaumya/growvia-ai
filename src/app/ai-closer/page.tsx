"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { FREELANCE_SERVICES } from "@/lib/constants";
import type { Conversation, Lead, Meeting, Proposal } from "@/types/database";
import { RefreshCw, Calendar, FileText, Handshake, Download } from "lucide-react";
import { exportProposalPdf } from "@/lib/pdf/export";

interface CloserData {
  leads: Lead[];
  conversations: Array<
    Conversation & { leads?: { business_name: string; email: string | null } | null }
  >;
  proposals: Array<Proposal & { leads?: { business_name: string } | null }>;
  meetings: Array<
    Meeting & { leads?: { business_name: string; email: string | null } | null }
  >;
}

export default function AICloserPage() {
  const [data, setData] = useState<CloserData | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Reply Analyzer state
  const [selectedLeadId, setSelectedLeadId] = useState("");
  const [replyText, setReplyText] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<{
    reply_category: string;
    objections: string[];
    objection_handling: string;
    recommended_services: string[];
    suggested_reply: string;
    meeting_agenda: string;
  } | null>(null);

  // Proposal state
  const [proposalService, setProposalService] = useState<string>(
    FREELANCE_SERVICES[0]
  );
  const [proposalLoading, setProposalLoading] = useState(false);

  // Meeting state
  const [meetingDate, setMeetingDate] = useState("");
  const [meetingNotes, setMeetingNotes] = useState("");
  const [bookingLoading, setBookingLoading] = useState(false);

  async function loadCloser() {
    setLoading(true);
    try {
      const res = await fetch("/api/agents/closer");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load AI Closer");
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load AI Closer");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCloser();
  }, []);

  async function handleSyncGmail() {
    setSyncing(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/agents/closer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync_replies" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gmail sync failed");
      setNotice(
        `Scanned ${json.scanned} inbox messages · Matched & classified ${json.matched} lead replies.`
      );
      await loadCloser();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gmail sync failed");
    } finally {
      setSyncing(false);
    }
  }

  async function handleAnalyzeReply(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedLeadId || !replyText) return;
    setAnalyzing(true);
    setError(null);
    try {
      const res = await fetch("/api/agents/closer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "analyze_reply",
          lead_id: selectedLeadId,
          reply_content: replyText,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Analysis failed");
      setAnalysisResult(json.analysis);
      await loadCloser();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reply analysis failed");
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleGenerateProposal() {
    if (!selectedLeadId) {
      setError("Select a lead first.");
      return;
    }
    setProposalLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/agents/closer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate_proposal",
          lead_id: selectedLeadId,
          service_name: proposalService,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Proposal generation failed");
      setNotice("Draft proposal generated and saved.");
      await loadCloser();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Proposal failed");
    } finally {
      setProposalLoading(false);
    }
  }

  async function handleBookMeeting(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedLeadId || !meetingDate) {
      setError("Select a lead and meeting date/time.");
      return;
    }
    const confirmed = window.confirm(
      "Confirm booking this meeting on Google Calendar?"
    );
    if (!confirmed) return;

    setBookingLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/agents/closer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "book_meeting",
          lead_id: selectedLeadId,
          meeting_date: meetingDate,
          meeting_notes: meetingNotes,
          confirmed: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Booking failed");
      setNotice("Meeting booked on Google Calendar.");
      setMeetingDate("");
      setMeetingNotes("");
      await loadCloser();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Booking failed");
    } finally {
      setBookingLoading(false);
    }
  }

  return (
    <AppShell
      title="AI Closer"
      subtitle="Classify replies, handle objections, generate proposals, and book confirmed discovery calls"
      actions={
        <button
          type="button"
          disabled={syncing}
          onClick={handleSyncGmail}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#3B82F6] px-3.5 py-2 text-sm font-medium text-white hover:bg-[#2563EB] disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
          <span>{syncing ? "Syncing Gmail..." : "Sync Gmail Replies"}</span>
        </button>
      }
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

      {loading ? (
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 text-sm text-[#64748B]">
          Loading AI Closer workspace...
        </div>
      ) : (
        data && (
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Left: Reply Analyzer & Objection Handler */}
            <section className="space-y-4 rounded-lg border border-[#E2E8F0] bg-white p-5">
              <div className="flex items-center gap-2">
                <Handshake className="h-4 w-4 text-[#3B82F6]" />
                <h2 className="text-base font-semibold text-[#1E293B]">
                  Reply Classifier &amp; Objection Analysis
                </h2>
              </div>

              <form onSubmit={handleAnalyzeReply} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                    Select Active Lead
                  </label>
                  <select
                    value={selectedLeadId}
                    onChange={(e) => setSelectedLeadId(e.target.value)}
                    className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
                  >
                    <option value="">-- Choose lead --</option>
                    {data.leads.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.business_name} ({l.lead_status})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                    Paste or Enter Client Reply
                  </label>
                  <textarea
                    rows={4}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Paste client email or WhatsApp reply here..."
                    className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={analyzing || !selectedLeadId}
                  className="rounded-md bg-[#3B82F6] px-4 py-2 text-sm font-medium text-white hover:bg-[#2563EB] disabled:opacity-50"
                >
                  {analyzing ? "Analyzing..." : "Classify & Suggest Reply"}
                </button>
              </form>

              {analysisResult && (
                <div className="space-y-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-[#1E293B]">
                      Reply Category:
                    </span>
                    <StatusBadge label={analysisResult.reply_category} />
                  </div>
                  {analysisResult.objections.length > 0 && (
                    <div>
                      <p className="text-xs font-semibold text-[#1E293B]">
                        Objections Detected:
                      </p>
                      <ul className="mt-1 list-disc pl-5 text-xs text-[#64748B]">
                        {analysisResult.objections.map((o, i) => (
                          <li key={i}>{o}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div>
                    <p className="text-xs font-semibold text-[#1E293B]">
                      How to Handle:
                    </p>
                    <p className="mt-0.5 text-xs text-[#64748B]">
                      {analysisResult.objection_handling}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#1E293B]">
                      Suggested Reply:
                    </p>
                    <p className="mt-1 whitespace-pre-line rounded border border-[#E2E8F0] bg-white p-3 text-xs text-[#1E293B]">
                      {analysisResult.suggested_reply}
                    </p>
                    <button
                      type="button"
                      disabled={savingDraft || !selectedLeadId}
                      onClick={async () => {
                        setSavingDraft(true);
                        setError(null);
                        setNotice(null);
                        try {
                          const leadObj = data.leads.find(
                            (l) => l.id === selectedLeadId
                          );
                          const res = await fetch("/api/agents/closer", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              action: "save_reply_draft",
                              lead_id: selectedLeadId,
                              subject: `Re: ${leadObj?.business_name ?? "Follow-up"}`,
                              message_body: analysisResult.suggested_reply,
                            }),
                          });
                          const json = await res.json();
                          if (!res.ok)
                            throw new Error(json.error || "Failed to save draft");
                          setNotice(
                            "Suggested reply saved as a draft in Email Center."
                          );
                        } catch (err) {
                          setError(
                            err instanceof Error
                              ? err.message
                              : "Failed to save draft"
                          );
                        } finally {
                          setSavingDraft(false);
                        }
                      }}
                      className="mt-2 rounded-md border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC] disabled:opacity-50"
                    >
                      {savingDraft
                        ? "Saving Draft..."
                        : "Save Suggested Reply as Draft"}
                    </button>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#1E293B]">
                      Discovery Call Agenda:
                    </p>
                    <p className="mt-0.5 whitespace-pre-line text-xs text-[#64748B]">
                      {analysisResult.meeting_agenda}
                    </p>
                  </div>
                </div>
              )}
            </section>

            {/* Right: Proposals & Calendar Booking */}
            <div className="space-y-6">
              <section className="rounded-lg border border-[#E2E8F0] bg-white p-5">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-[#3B82F6]" />
                  <h2 className="text-base font-semibold text-[#1E293B]">
                    Proposal &amp; Quotation Generator
                  </h2>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <select
                    value={proposalService}
                    onChange={(e) => setProposalService(e.target.value)}
                    className="flex-1 rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
                  >
                    {FREELANCE_SERVICES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={proposalLoading || !selectedLeadId}
                    onClick={handleGenerateProposal}
                    className="rounded-md bg-[#1E3A5F] px-4 py-2 text-sm font-medium text-white hover:bg-[#162D4A] disabled:opacity-50"
                  >
                    {proposalLoading ? "Generating..." : "Draft Proposal"}
                  </button>
                </div>

                {data.proposals.length > 0 && (
                  <div className="mt-4 divide-y divide-[#E2E8F0] rounded-md border border-[#E2E8F0]">
                    {data.proposals.slice(0, 4).map((p) => (
                      <div key={p.id} className="p-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#1E293B]">
                            {p.leads?.business_name ?? "Lead"} — {p.service_name}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                exportProposalPdf(
                                  p,
                                  p.leads?.business_name ?? "Client"
                                )
                              }
                              className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] bg-white px-2 py-0.5 text-[11px] font-medium text-[#1E293B] hover:bg-[#F8FAFC]"
                            >
                              <Download className="h-3 w-3" />
                              <span>PDF</span>
                            </button>
                            <StatusBadge label={p.proposal_status} />
                          </div>
                        </div>
                        <p className="mt-1 line-clamp-2 text-[#64748B]">
                          {p.proposal_content}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="rounded-lg border border-[#E2E8F0] bg-white p-5">
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-[#3B82F6]" />
                  <h2 className="text-base font-semibold text-[#1E293B]">
                    Book Discovery Call (Google Calendar)
                  </h2>
                </div>
                <form onSubmit={handleBookMeeting} className="mt-3 space-y-3">
                  <input
                    type="datetime-local"
                    required
                    value={meetingDate}
                    onChange={(e) => setMeetingDate(e.target.value)}
                    className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Meeting agenda / notes..."
                    value={meetingNotes}
                    onChange={(e) => setMeetingNotes(e.target.value)}
                    className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={bookingLoading || !selectedLeadId}
                    className="w-full rounded-md bg-[#16A34A] px-4 py-2 text-sm font-medium text-white hover:bg-[#15803D] disabled:opacity-50"
                  >
                    {bookingLoading
                      ? "Booking..."
                      : "Confirm & Create Calendar Event"}
                  </button>
                </form>

                {data.meetings.length > 0 && (
                  <div className="mt-4 divide-y divide-[#E2E8F0] rounded-md border border-[#E2E8F0]">
                    {data.meetings.map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center justify-between p-3 text-xs"
                      >
                        <div>
                          <p className="font-medium text-[#1E293B]">
                            {m.leads?.business_name ?? "Lead"}
                          </p>
                          <p className="text-[#64748B]">
                            {new Date(m.meeting_date).toLocaleString()}
                          </p>
                        </div>
                        <StatusBadge label={m.meeting_status} />
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        )
      )}
    </AppShell>
  );
}

