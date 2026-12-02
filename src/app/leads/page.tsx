"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { LEAD_STATUS_LABELS, TARGET_INDUSTRIES } from "@/lib/constants";
import type {
  Audit,
  Conversation,
  Followup,
  Lead,
  LeadStatus,
  Meeting,
  Message,
  Proposal,
} from "@/types/database";
import { Search, Trash2, ExternalLink, Sparkles } from "lucide-react";

export default function LeadsCrmPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [industryFilter, setIndustryFilter] = useState("");
  const [sortBy, setSortBy] = useState("discovered_at");

  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [detailTab, setDetailTab] = useState<
    "overview" | "audits" | "messages" | "activity"
  >("overview");
  const [detailLoading, setDetailLoading] = useState(false);
  const [quickProcessing, setQuickProcessing] = useState(false);
  const [related, setRelated] = useState<{
    audits: Audit[];
    messages: Message[];
    conversations: Conversation[];
    followups: Followup[];
    proposals: Proposal[];
    meetings: Meeting[];
  }>({
    audits: [],
    messages: [],
    conversations: [],
    followups: [],
    proposals: [],
    meetings: [],
  });
  const [notesDraft, setNotesDraft] = useState("");
  const [statusDraft, setStatusDraft] = useState<LeadStatus>("new");
  const [savingDetail, setSavingDetail] = useState(false);

  async function loadLeads() {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (statusFilter) params.set("status", statusFilter);
      if (industryFilter) params.set("industry", industryFilter);
      params.set("sort", sortBy);

      const res = await fetch(`/api/leads?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load leads");
      setLeads(json.leads ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load leads");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadLeads();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, industryFilter, sortBy]);

  async function openLead(lead: Lead) {
    setSelectedLead(lead);
    setDetailTab("overview");
    setNotesDraft(lead.notes || "");
    setStatusDraft(lead.lead_status);
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/leads/${lead.id}`);
      if (res.ok) {
        const json = await res.json();
        setRelated({
          audits: json.audits ?? [],
          messages: json.messages ?? [],
          conversations: json.conversations ?? [],
          followups: json.followups ?? [],
          proposals: json.proposals ?? [],
          meetings: json.meetings ?? [],
        });
      }
    } finally {
      setDetailLoading(false);
    }
  }

  async function saveLeadDetails() {
    if (!selectedLead) return;
    setSavingDetail(true);
    try {
      const res = await fetch(`/api/leads/${selectedLead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lead_status: statusDraft,
          notes: notesDraft,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Update failed");
      setLeads((prev) =>
        prev.map((l) => (l.id === selectedLead.id ? json.lead : l))
      );
      setSelectedLead(json.lead);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update lead");
    } finally {
      setSavingDetail(false);
    }
  }

  async function deleteLead(lead: Lead) {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${lead.business_name}"? This cannot be undone.`
    );
    if (!confirmed) return;

    const res = await fetch(`/api/leads/${lead.id}`, { method: "DELETE" });
    if (res.ok) {
      setLeads((prev) => prev.filter((l) => l.id !== lead.id));
      if (selectedLead?.id === lead.id) setSelectedLead(null);
    }
  }

  return (
    <AppShell
      title="Leads & CRM"
      subtitle="Manage discovered prospects, verification status, lead scores, and pipeline stages"
    >
      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[#E2E8F0] bg-white p-4">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#64748B]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") loadLeads();
            }}
            placeholder="Search business, city, email, website..."
            className="w-full rounded-md border border-[#E2E8F0] py-2 pl-9 pr-3 text-sm"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
        >
          <option value="">All Statuses</option>
          {Object.entries(LEAD_STATUS_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>

        <select
          value={industryFilter}
          onChange={(e) => setIndustryFilter(e.target.value)}
          className="rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
        >
          <option value="">All Industries</option>
          {TARGET_INDUSTRIES.map((i) => (
            <option key={i} value={i}>
              {i}
            </option>
          ))}
        </select>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className="rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
        >
          <option value="discovered_at">Newest First</option>
          <option value="lead_score">Highest Score</option>
        </select>

        <button
          type="button"
          onClick={loadLeads}
          className="rounded-md bg-[#3B82F6] px-4 py-2 text-sm font-medium text-white hover:bg-[#2563EB]"
        >
          Search
        </button>
      </div>

      {error && (
        <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#DC2626]">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className={selectedLead ? "lg:col-span-2" : "lg:col-span-3"}>
          <section className="rounded-lg border border-[#E2E8F0] bg-white">
            {loading ? (
              <div className="p-6 text-sm text-[#64748B]">Loading CRM leads...</div>
            ) : leads.length === 0 ? (
              <div className="p-6 text-sm text-[#64748B]">
                No leads match the current filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs text-[#64748B]">
                      <th className="px-4 py-3 font-medium">Business Name</th>
                      <th className="px-4 py-3 font-medium">Industry</th>
                      <th className="px-4 py-3 font-medium">Location</th>
                      <th className="px-4 py-3 font-medium">Website</th>
                      <th className="px-4 py-3 font-medium">Score</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {leads.map((lead) => (
                      <tr
                        key={lead.id}
                        className={`cursor-pointer hover:bg-[#F8FAFC] ${
                          selectedLead?.id === lead.id ? "bg-[#EFF6FF]" : ""
                        }`}
                        onClick={() => openLead(lead)}
                      >
                        <td className="px-4 py-3 font-medium text-[#1E293B]">
                          {lead.business_name}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#64748B]">
                          {lead.industry}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#64748B]">
                          {lead.city ? `${lead.city}, ` : ""}
                          {lead.country}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {lead.website_url ? (
                            <a
                              href={lead.website_url}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1 text-[#3B82F6] hover:underline"
                            >
                              <span>{lead.normalized_website || "Visit"}</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : (
                            <span className="text-[#64748B]">Not Found</span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-semibold text-[#1E293B]">
                          {lead.lead_score}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge label={lead.lead_status} />
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteLead(lead);
                            }}
                            className="rounded p-1 text-[#64748B] hover:bg-[#FEF2F2] hover:text-[#DC2626]"
                            title="Delete lead"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        {/* Lead Detail Panel */}
        {selectedLead && (
          <aside className="rounded-lg border border-[#E2E8F0] bg-white p-5">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-base font-semibold text-[#1E293B]">
                  {selectedLead.business_name}
                </h2>
                <p className="text-xs text-[#64748B]">
                  {selectedLead.industry} ·{" "}
                  {selectedLead.city ? `${selectedLead.city}, ` : ""}
                  {selectedLead.country}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLead(null)}
                className="text-xs text-[#64748B] hover:text-[#1E293B]"
              >
                Close
              </button>
            </div>

            {/* Detail Tabs */}
            <div className="mt-3 flex flex-wrap gap-1 border-b border-[#E2E8F0] pb-2">
              {[
                { key: "overview", label: "Details" },
                { key: "audits", label: `Audits (${related.audits.length})` },
                { key: "messages", label: `Messages (${related.messages.length})` },
                {
                  key: "activity",
                  label: `CRM (${
                    related.conversations.length +
                    related.followups.length +
                    related.proposals.length +
                    related.meetings.length
                  })`,
                },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() =>
                    setDetailTab(
                      t.key as "overview" | "audits" | "messages" | "activity"
                    )
                  }
                  className={`rounded px-2 py-1 text-xs font-medium ${
                    detailTab === t.key
                      ? "bg-[#1E3A5F] text-white"
                      : "text-[#64748B] hover:bg-[#F8FAFC]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {detailLoading && (
              <p className="mt-3 text-xs text-[#64748B]">
                Loading lead history...
              </p>
            )}

            {detailTab === "overview" && (
              <>
                <div className="mt-4 space-y-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
                  <div>
                    <span className="text-[#64748B]">Email: </span>
                    <span className="font-medium text-[#1E293B]">
                      {selectedLead.email ?? "Not Found"}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#64748B]">Phone: </span>
                    <span className="font-medium text-[#1E293B]">
                      {selectedLead.phone ?? "Not Found"}
                    </span>
                    {selectedLead.phone && (
                      <a
                        href={`https://wa.me/${selectedLead.phone.replace(/\D/g, "")}`}
                        target="_blank"
                        rel="noreferrer"
                        className="ml-2 text-[#16A34A] hover:underline"
                      >
                        Chat on WhatsApp
                      </a>
                    )}
                  </div>
                  <div>
                    <span className="text-[#64748B]">Website: </span>
                    <span className="font-medium text-[#1E293B]">
                      {selectedLead.website_url ?? "Not Found"}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#64748B]">Verification: </span>
                    <StatusBadge label={selectedLead.verification_status} />
                  </div>
                  <div>
                    <span className="text-[#64748B]">Source: </span>
                    <a
                      href={selectedLead.source_url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#3B82F6] hover:underline"
                    >
                      Open Source URL
                    </a>
                  </div>
                </div>

                <div className="mt-4 space-y-3">
                  <button
                    type="button"
                    disabled={quickProcessing}
                    onClick={async () => {
                      if (!selectedLead) return;
                      setQuickProcessing(true);
                      setError(null);
                      try {
                        const res = await fetch("/api/agents/quick-process", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ lead_id: selectedLead.id }),
                        });
                        const json = await res.json();
                        if (!res.ok) throw new Error(json.error || "Quick process failed");
                        const updatedLead: Lead = {
                          ...selectedLead,
                          lead_score: json.lead_score ?? selectedLead.lead_score,
                          lead_status: "draft_ready",
                        };
                        setSelectedLead(updatedLead);
                        setStatusDraft("draft_ready");
                        setLeads((prev) =>
                          prev.map((l) => (l.id === updatedLead.id ? updatedLead : l))
                        );
                        await openLead(updatedLead);
                      } catch (err) {
                        setError(
                          err instanceof Error ? err.message : "Quick process failed"
                        );
                      } finally {
                        setQuickProcessing(false);
                      }
                    }}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-2 text-xs font-medium text-[#1D4ED8] hover:bg-[#DBEAFE] disabled:opacity-60"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>
                      {quickProcessing
                        ? "Running Audit & Writing Pitch..."
                        : "1-Click Audit & Write Pitch"}
                    </span>
                  </button>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                      Lead Status
                    </label>
                    <select
                      value={statusDraft}
                      onChange={(e) => setStatusDraft(e.target.value as LeadStatus)}
                      className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
                    >
                      {Object.entries(LEAD_STATUS_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                      Notes
                    </label>
                    <textarea
                      rows={4}
                      value={notesDraft}
                      onChange={(e) => setNotesDraft(e.target.value)}
                      className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
                      placeholder="Add notes about this prospect..."
                    />
                  </div>

                  <button
                    type="button"
                    disabled={savingDetail}
                    onClick={saveLeadDetails}
                    className="w-full rounded-md bg-[#3B82F6] px-4 py-2 text-sm font-medium text-white hover:bg-[#2563EB] disabled:opacity-60"
                  >
                    {savingDetail ? "Saving..." : "Update Lead"}
                  </button>
                </div>
              </>
            )}

            {detailTab === "audits" && (
              <div className="mt-4 space-y-2">
                {related.audits.length === 0 ? (
                  <p className="text-xs text-[#64748B]">No audits yet.</p>
                ) : (
                  related.audits.map((a) => (
                    <div
                      key={a.id}
                      className="rounded-md border border-[#E2E8F0] p-3 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <StatusBadge label={a.audit_status} />
                        <span className="text-[#64748B]">
                          {new Date(a.created_at).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="mt-1 text-[#1E293B]">
                        Perf: {a.performance_score ?? "N/A"} · SEO:{" "}
                        {a.seo_score ?? "N/A"} · Issues: {a.issues.length}
                      </p>
                    </div>
                  ))
                )}
              </div>
            )}

            {detailTab === "messages" && (
              <div className="mt-4 space-y-2">
                {related.messages.length === 0 ? (
                  <p className="text-xs text-[#64748B]">No messages yet.</p>
                ) : (
                  related.messages.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-md border border-[#E2E8F0] p-3 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-medium capitalize text-[#1E293B]">
                          {m.message_type.replace(/_/g, " ")}
                        </span>
                        <StatusBadge label={m.approval_status} />
                      </div>
                      <p className="mt-1 font-medium text-[#1E293B]">
                        {m.subject}
                      </p>
                      <p className="mt-1 line-clamp-3 text-[#64748B]">
                        {m.message_body}
                      </p>
                    </div>
                  ))
                )}
              </div>
            )}

            {detailTab === "activity" && (
              <div className="mt-4 space-y-3 text-xs">
                <div>
                  <p className="font-semibold text-[#1E293B]">
                    Conversations ({related.conversations.length})
                  </p>
                  {related.conversations.length === 0 ? (
                    <p className="text-[#64748B]">None</p>
                  ) : (
                    related.conversations.map((c) => (
                      <div
                        key={c.id}
                        className="mt-1 rounded border border-[#E2E8F0] p-2"
                      >
                        <div className="flex justify-between text-[#64748B]">
                          <span className="capitalize">{c.sender_type}</span>
                          {c.reply_category && (
                            <StatusBadge label={c.reply_category} />
                          )}
                        </div>
                        <p className="mt-1 line-clamp-2 text-[#1E293B]">
                          {c.message_content}
                        </p>
                      </div>
                    ))
                  )}
                </div>

                <div>
                  <p className="font-semibold text-[#1E293B]">
                    Follow-ups ({related.followups.length})
                  </p>
                  {related.followups.length === 0 ? (
                    <p className="text-[#64748B]">None</p>
                  ) : (
                    related.followups.map((f) => (
                      <div
                        key={f.id}
                        className="mt-1 flex items-center justify-between rounded border border-[#E2E8F0] p-2"
                      >
                        <span>
                          {new Date(f.followup_date).toLocaleDateString()} ·{" "}
                          {f.notes}
                        </span>
                        <StatusBadge label={f.followup_status} />
                      </div>
                    ))
                  )}
                </div>

                <div>
                  <p className="font-semibold text-[#1E293B]">
                    Proposals ({related.proposals.length})
                  </p>
                  {related.proposals.length === 0 ? (
                    <p className="text-[#64748B]">None</p>
                  ) : (
                    related.proposals.map((p) => (
                      <div
                        key={p.id}
                        className="mt-1 flex items-center justify-between rounded border border-[#E2E8F0] p-2"
                      >
                        <span>
                          {p.service_name} ({p.quoted_price})
                        </span>
                        <StatusBadge label={p.proposal_status} />
                      </div>
                    ))
                  )}
                </div>

                <div>
                  <p className="font-semibold text-[#1E293B]">
                    Meetings ({related.meetings.length})
                  </p>
                  {related.meetings.length === 0 ? (
                    <p className="text-[#64748B]">None</p>
                  ) : (
                    related.meetings.map((m) => (
                      <div
                        key={m.id}
                        className="mt-1 flex items-center justify-between rounded border border-[#E2E8F0] p-2"
                      >
                        <span>
                          {new Date(m.meeting_date).toLocaleString()}
                        </span>
                        <StatusBadge label={m.meeting_status} />
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </aside>
        )}
      </div>
    </AppShell>
  );
}

