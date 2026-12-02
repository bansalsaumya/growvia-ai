"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import type { Audit, Lead } from "@/types/database";
import { Globe, RotateCcw, Download } from "lucide-react";
import { exportAuditPdf } from "@/lib/pdf/export";

type AuditWithLead = Audit & {
  leads?: {
    business_name: string;
    industry: string;
    city: string;
    country: string;
  } | null;
};

export default function WebsiteAuditorPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [audits, setAudits] = useState<AuditWithLead[]>([]);
  const [selectedLeadId, setSelectedLeadId] = useState("");
  const [customUrl, setCustomUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeAudit, setActiveAudit] = useState<Audit | null>(null);

  async function loadInitial() {
    const [leadsRes, auditsRes] = await Promise.all([
      fetch("/api/leads"),
      fetch("/api/agents/website-auditor"),
    ]);
    if (leadsRes.ok) {
      const lJson = await leadsRes.json();
      setLeads(lJson.leads ?? []);
    }
    if (auditsRes.ok) {
      const aJson = await auditsRes.json();
      setAudits(aJson.audits ?? []);
      if (aJson.audits?.length > 0 && !activeAudit) {
        setActiveAudit(aJson.audits[0]);
      }
    }
  }

  useEffect(() => {
    loadInitial();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleStartAudit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!selectedLeadId && !customUrl) {
      setError("Select a lead or enter a website URL to audit.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/agents/website-auditor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lead_id: selectedLeadId || undefined,
          website_url: customUrl || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Audit failed");
      setActiveAudit(json.audit);
      await loadInitial();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Website audit failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AppShell
      title="AI Website Auditor"
      subtitle="Inspect accessibility, mobile responsiveness, PageSpeed performance, SEO, and conversion elements"
    >
      <form
        onSubmit={handleStartAudit}
        className="rounded-lg border border-[#E2E8F0] bg-white p-5"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#1E293B]">
              Select Lead from CRM
            </label>
            <select
              value={selectedLeadId}
              onChange={(e) => {
                setSelectedLeadId(e.target.value);
                const found = leads.find((l) => l.id === e.target.value);
                if (found?.website_url) setCustomUrl(found.website_url);
                else setCustomUrl("");
              }}
              className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
            >
              <option value="">-- Select a lead --</option>
              {leads.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.business_name} ({l.website_url ? l.normalized_website : "No Website"})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#1E293B]">
              Or Enter Website URL Directly
            </label>
            <input
              type="url"
              placeholder="https://example.com"
              value={customUrl}
              onChange={(e) => setCustomUrl(e.target.value)}
              className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-md bg-[#3B82F6] px-4 py-2 text-sm font-medium text-white hover:bg-[#2563EB] disabled:opacity-60"
          >
            <Globe className="h-4 w-4" />
            <span>{loading ? "Running Audit..." : "Start Audit"}</span>
          </button>
        </div>
      </form>

      {error && (
        <div className="flex items-center justify-between rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#DC2626]">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => handleStartAudit()}
            className="inline-flex items-center gap-1 rounded border border-[#FECACA] bg-white px-2.5 py-1 text-xs font-medium text-[#DC2626]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Active Audit Report */}
      {activeAudit && (
        <section className="space-y-4 rounded-lg border border-[#E2E8F0] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
            <div>
              <h2 className="text-base font-semibold text-[#1E293B]">
                Audit Report{" "}
                {activeAudit.website_url
                  ? `— ${activeAudit.website_url}`
                  : "— Website Opportunity Report"}
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const selectedLeadObj = leads.find((l) => l.id === selectedLeadId);
                  const bizName =
                    selectedLeadObj?.business_name ||
                    activeAudit.website_url ||
                    "Website Audit";
                  exportAuditPdf(activeAudit, bizName);
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download PDF</span>
              </button>
              <StatusBadge label={activeAudit.audit_status} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <p className="text-xs text-[#64748B]">Performance Score</p>
              <p className="mt-1 text-xl font-semibold text-[#1E293B]">
                {activeAudit.performance_score !== null
                  ? `${activeAudit.performance_score}/100`
                  : "N/A"}
              </p>
            </div>
            <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <p className="text-xs text-[#64748B]">SEO Score</p>
              <p className="mt-1 text-xl font-semibold text-[#1E293B]">
                {activeAudit.seo_score !== null
                  ? `${activeAudit.seo_score}/100`
                  : "N/A"}
              </p>
            </div>
            <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <p className="text-xs text-[#64748B]">Mobile Status</p>
              <p className="mt-1 text-sm font-semibold text-[#1E293B]">
                {activeAudit.mobile_status}
              </p>
            </div>
            <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <p className="text-xs text-[#64748B]">Security</p>
              <p className="mt-1 text-sm font-semibold text-[#1E293B]">
                {activeAudit.security_status}
              </p>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-[#1E293B]">
              Identified Issues ({activeAudit.issues.length})
            </h3>
            <div className="mt-3 space-y-3">
              {activeAudit.issues.map((issue, idx) => (
                <div
                  key={idx}
                  className="rounded-md border border-[#E2E8F0] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-[#1E293B]">
                      {issue.title}
                    </p>
                    <div className="flex items-center gap-2">
                      <StatusBadge
                        label={issue.severity}
                        variant={
                          issue.severity === "High"
                            ? "error"
                            : issue.severity === "Medium"
                              ? "warning"
                              : "neutral"
                        }
                      />
                      <span className="rounded bg-[#EFF6FF] px-2 py-0.5 text-xs font-medium text-[#1D4ED8]">
                        {issue.suggested_service}
                      </span>
                    </div>
                  </div>
                  <p className="mt-2 text-sm text-[#1E293B]">
                    {issue.description}
                  </p>
                  <p className="mt-1 text-xs text-[#64748B]">
                    <strong>Evidence:</strong> {issue.evidence}
                  </p>
                  <p className="mt-1 text-xs text-[#16A34A]">
                    <strong>Recommended Solution:</strong>{" "}
                    {issue.recommended_solution}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {activeAudit.recommendations.length > 0 && (
            <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <h3 className="text-sm font-semibold text-[#1E293B]">
                Summary Recommendations
              </h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[#1E293B]">
                {activeAudit.recommendations.map((rec, i) => (
                  <li key={i}>{rec}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* Recent Saved Audits */}
      <section className="rounded-lg border border-[#E2E8F0] bg-white">
        <div className="border-b border-[#E2E8F0] px-5 py-3">
          <h2 className="text-sm font-semibold text-[#1E293B]">
            Saved Audit History ({audits.length})
          </h2>
        </div>
        {audits.length === 0 ? (
          <div className="p-6 text-sm text-[#64748B]">
            No audits saved yet. Select a lead above and click Start Audit.
          </div>
        ) : (
          <div className="divide-y divide-[#E2E8F0]">
            {audits.map((a) => (
              <div
                key={a.id}
                onClick={() => setActiveAudit(a)}
                className="flex cursor-pointer flex-wrap items-center justify-between gap-3 px-5 py-3 hover:bg-[#F8FAFC]"
              >
                <div>
                  <p className="text-sm font-medium text-[#1E293B]">
                    {a.leads?.business_name ?? a.website_url ?? "Website Audit"}
                  </p>
                  <p className="text-xs text-[#64748B]">
                    {a.website_url ?? "No Website"} · {a.issues.length} issues ·{" "}
                    {new Date(a.created_at).toLocaleString()}
                  </p>
                </div>
                <StatusBadge label={a.audit_status} />
              </div>
            ))}
          </div>
        )}
      </section>
    </AppShell>
  );
}

