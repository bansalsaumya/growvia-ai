"use client";

import React, { useState } from "react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { TARGET_COUNTRIES, TARGET_INDUSTRIES } from "@/lib/constants";
import type { Lead } from "@/types/database";
import { Search, Download, Plus, ExternalLink, RotateCcw, Sparkles, CheckCircle2 } from "lucide-react";
import Link from "next/link";

export default function LeadHunterPage() {
  const [country, setCountry] = useState("India");
  const [city, setCity] = useState("Delhi");
  const [customQuery, setCustomQuery] = useState("");
  const [selectedIndustries, setSelectedIndustries] = useState<string[]>([
    "Real Estate",
    "Restaurants & Cafes",
  ]);
  const [limit, setLimit] = useState(10);
  const [websiteRequirement, setWebsiteRequirement] = useState<
    "all" | "with_website" | "without_website"
  >("all");
  const [minScore, setMinScore] = useState(0);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<Lead[]>([]);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [processedIds, setProcessedIds] = useState<Record<string, boolean>>({});
  const [summary, setSummary] = useState<{
    discovered: number;
    savedCount: number;
    duplicateCount: number;
    errors: string[];
  } | null>(null);

  // Manual Lead Entry state
  const [showManual, setShowManual] = useState(false);
  const [manualName, setManualName] = useState("");
  const [manualIndustry, setManualIndustry] = useState<string>(TARGET_INDUSTRIES[0]);
  const [manualCountry, setManualCountry] = useState("India");
  const [manualCity, setManualCity] = useState("");
  const [manualWebsite, setManualWebsite] = useState("");
  const [manualEmail, setManualEmail] = useState("");
  const [manualPhone, setManualPhone] = useState("");
  const [manualSaving, setManualSaving] = useState(false);

  function toggleIndustry(ind: string) {
    setSelectedIndustries((prev) =>
      prev.includes(ind) ? prev.filter((i) => i !== ind) : [...prev, ind]
    );
  }

  async function handleSearch(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (selectedIndustries.length === 0 && !customQuery.trim()) {
      setError("Please select at least one industry or enter a custom keyword.");
      return;
    }

    setLoading(true);
    setError(null);
    setSummary(null);

    try {
      const res = await fetch("/api/agents/lead-hunter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          country,
          city,
          industries: selectedIndustries,
          customQuery: customQuery.trim(),
          limit,
          websiteRequirement,
          minScore,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Lead discovery failed");
      }
      setResults(json.leads ?? []);
      setSummary({
        discovered: json.discovered ?? 0,
        savedCount: json.savedCount ?? 0,
        duplicateCount: json.duplicateCount ?? 0,
        errors: json.errors ?? [],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lead discovery failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    setManualSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          business_name: manualName,
          industry: manualIndustry,
          country: manualCountry,
          city: manualCity,
          website_url: manualWebsite,
          email: manualEmail,
          phone: manualPhone,
          source_url: manualWebsite || "manual_entry",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to add lead");
      setResults((prev) => [json.lead, ...prev]);
      setShowManual(false);
      setManualName("");
      setManualWebsite("");
      setManualEmail("");
      setManualPhone("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add manual lead");
    } finally {
      setManualSaving(false);
    }
  }

  async function handleQuickProcess(leadId: string) {
    setProcessingId(leadId);
    setError(null);
    try {
      const res = await fetch("/api/agents/quick-process", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lead_id: leadId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Audit & Pitch failed");
      setProcessedIds((prev) => ({ ...prev, [leadId]: true }));
      setResults((prev) =>
        prev.map((l) =>
          l.id === leadId
            ? { ...l, lead_score: json.lead_score ?? l.lead_score, lead_status: "draft_ready" }
            : l
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Audit & Pitch failed");
    } finally {
      setProcessingId(null);
    }
  }

  function exportCsv() {
    if (results.length === 0) return;
    const headers = [
      "Business Name",
      "Industry",
      "Country",
      "City",
      "Website",
      "Email",
      "Phone",
      "Verification",
      "Lead Score",
      "Source URL",
    ];
    const rows = results.map((l) => [
      l.business_name,
      l.industry,
      l.country,
      l.city,
      l.website_url ?? "Not Found",
      l.email ?? "Not Found",
      l.phone ?? "Not Found",
      l.verification_status,
      String(l.lead_score),
      l.source_url,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `growvia-leads-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <AppShell
      title="AI Lead Hunter"
      subtitle="Discover and verify real businesses using configured search & Places APIs"
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowManual(!showManual)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-medium text-[#1E293B] hover:bg-[#F8FAFC]"
          >
            <Plus className="h-4 w-4" />
            <span>Add Manual Lead</span>
          </button>
          {results.length > 0 && (
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-medium text-[#1E293B] hover:bg-[#F8FAFC]"
            >
              <Download className="h-4 w-4" />
              <span>Export CSV</span>
            </button>
          )}
        </div>
      }
    >
      {/* Manual Lead Entry Form */}
      {showManual && (
        <form
          onSubmit={handleManualSubmit}
          className="rounded-lg border border-[#E2E8F0] bg-white p-5"
        >
          <h2 className="text-base font-semibold text-[#1E293B]">
            Add Business Manually
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Business Name *
              </label>
              <input
                type="text"
                required
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Industry *
              </label>
              <select
                value={manualIndustry}
                onChange={(e) => setManualIndustry(e.target.value)}
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              >
                {TARGET_INDUSTRIES.map((i) => (
                  <option key={i} value={i}>
                    {i}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Country *
              </label>
              <input
                type="text"
                required
                value={manualCountry}
                onChange={(e) => setManualCountry(e.target.value)}
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                City
              </label>
              <input
                type="text"
                value={manualCity}
                onChange={(e) => setManualCity(e.target.value)}
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Website URL
              </label>
              <input
                type="url"
                placeholder="https://..."
                value={manualWebsite}
                onChange={(e) => setManualWebsite(e.target.value)}
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Email
              </label>
              <input
                type="email"
                value={manualEmail}
                onChange={(e) => setManualEmail(e.target.value)}
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Phone
              </label>
              <input
                type="text"
                value={manualPhone}
                onChange={(e) => setManualPhone(e.target.value)}
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowManual(false)}
              className="rounded-md border border-[#E2E8F0] px-3 py-1.5 text-sm text-[#64748B]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={manualSaving}
              className="rounded-md bg-[#3B82F6] px-4 py-1.5 text-sm font-medium text-white hover:bg-[#2563EB]"
            >
              {manualSaving ? "Saving..." : "Save Lead"}
            </button>
          </div>
        </form>
      )}

      {/* Search Form */}
      <form
        onSubmit={handleSearch}
        className="rounded-lg border border-[#E2E8F0] bg-white p-5"
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#1E293B]">
              Country
            </label>
            <select
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
            >
              {TARGET_COUNTRIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#1E293B]">
              City
            </label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g. Delhi, Mumbai, Dubai"
              className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#1E293B]">
              Lead Quantity
            </label>
            <input
              type="number"
              min={1}
              max={30}
              value={limit}
              onChange={(e) => setLimit(Number(e.target.value))}
              className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#1E293B]">
              Website Filter
            </label>
            <select
              value={websiteRequirement}
              onChange={(e) =>
                setWebsiteRequirement(
                  e.target.value as "all" | "with_website" | "without_website"
                )
              }
              className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
            >
              <option value="all">All Businesses</option>
              <option value="with_website">Has Website Only</option>
              <option value="without_website">No Website Only</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#1E293B]">
              Min Lead Score (0-100)
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={minScore}
              onChange={(e) => setMinScore(Number(e.target.value))}
              className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="mt-4">
          <label className="mb-1 block text-xs font-medium text-[#1E293B]">
            Custom Keyword / Exact Search (Optional)
          </label>
          <input
            type="text"
            value={customQuery}
            onChange={(e) => setCustomQuery(e.target.value)}
            placeholder="e.g. PG, Boys PG, Dental Clinic, or PG in Ahmedabad"
            className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
          />
          <p className="mt-1 text-xs text-[#64748B]">
            Type a specific business keyword (e.g. &quot;PG&quot; with City &quot;Ahmedabad&quot;) to find exact local businesses instead of broad industry categories.
          </p>
        </div>

        <div className="mt-4">
          <label className="mb-2 block text-xs font-medium text-[#1E293B]">
            Industries (select one or more)
          </label>
          <div className="flex flex-wrap gap-2">
            {TARGET_INDUSTRIES.map((ind) => {
              const active = selectedIndustries.includes(ind);
              return (
                <button
                  key={ind}
                  type="button"
                  onClick={() => toggleIndustry(ind)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "border-[#3B82F6] bg-[#EFF6FF] text-[#1D4ED8]"
                      : "border-[#E2E8F0] bg-white text-[#64748B] hover:bg-[#F8FAFC]"
                  }`}
                >
                  {ind}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-5 flex items-center justify-end gap-3">
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-md bg-[#3B82F6] px-4 py-2 text-sm font-medium text-white hover:bg-[#2563EB] disabled:opacity-60"
          >
            <Search className="h-4 w-4" />
            <span>{loading ? "Searching & Verifying..." : "Start Search"}</span>
          </button>
        </div>
      </form>

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#DC2626]">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => handleSearch()}
            className="inline-flex items-center gap-1 rounded border border-[#FECACA] bg-white px-2.5 py-1 text-xs font-medium text-[#DC2626]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {summary && (
        <div className="rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3 text-sm text-[#1E3A5F]">
          Discovered <strong>{summary.discovered}</strong> businesses · Saved{" "}
          <strong>{summary.savedCount}</strong> new leads · Skipped{" "}
          <strong>{summary.duplicateCount}</strong> duplicates.
          {summary.errors.length > 0 && (
            <p className="mt-1 text-xs text-[#DC2626]">
              Notes: {summary.errors.join(" | ")}
            </p>
          )}
        </div>
      )}

      {/* Results Table */}
      <section className="rounded-lg border border-[#E2E8F0] bg-white">
        <div className="border-b border-[#E2E8F0] px-5 py-3">
          <h2 className="text-sm font-semibold text-[#1E293B]">
            Discovered Leads ({results.length})
          </h2>
        </div>
        {results.length === 0 ? (
          <div className="p-6 text-sm text-[#64748B]">
            {loading
              ? "Searching configured business directories and verifying websites..."
              : "Run a search above to discover and verify leads."}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs text-[#64748B]">
                  <th className="px-4 py-3 font-medium">Business</th>
                  <th className="px-4 py-3 font-medium">Website</th>
                  <th className="px-4 py-3 font-medium">Contact</th>
                  <th className="px-4 py-3 font-medium">Verification</th>
                  <th className="px-4 py-3 font-medium">Score</th>
                  <th className="px-4 py-3 font-medium">Source</th>
                  <th className="px-4 py-3 font-medium">1-Click Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {results.map((lead) => (
                  <tr key={lead.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#1E293B]">
                        {lead.business_name}
                      </p>
                      <p className="text-xs text-[#64748B]">
                        {lead.industry} · {lead.city ? `${lead.city}, ` : ""}
                        {lead.country}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      {lead.website_url ? (
                        <a
                          href={lead.website_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-[#3B82F6] hover:underline"
                        >
                          <span>{lead.normalized_website || lead.website_url}</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <span className="text-xs text-[#64748B]">Not Found</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#1E293B]">
                      <div>Email: {lead.email ?? "Not Found"}</div>
                      <div className="text-[#64748B]">
                        Phone: {lead.phone ?? "Not Found"}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge label={lead.verification_status} />
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#1E293B]">
                      {lead.lead_score}
                    </td>
                    <td className="px-4 py-3">
                      <a
                        href={lead.source_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-[#3B82F6] hover:underline"
                      >
                        Source
                      </a>
                    </td>
                    <td className="px-4 py-3">
                      {processedIds[lead.id] ? (
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded bg-[#DCFCE7] px-2 py-1 text-xs font-medium text-[#15803D]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Pitch Ready
                          </span>
                          <Link
                            href="/ai-writer"
                            className="text-xs font-medium text-[#3B82F6] hover:underline"
                          >
                            Open Draft
                          </Link>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={processingId === lead.id}
                          onClick={() => handleQuickProcess(lead.id)}
                          className="inline-flex items-center gap-1.5 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-1 text-xs font-medium text-[#1D4ED8] hover:bg-[#DBEAFE] disabled:opacity-60"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>
                            {processingId === lead.id
                              ? "Processing..."
                              : "Audit & Pitch"}
                          </span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </AppShell>
  );
}

