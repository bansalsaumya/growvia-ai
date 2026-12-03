"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { useBrand } from "@/components/BrandContext";
import { StatusBadge } from "@/components/StatusBadge";
import type { SocialAccount, SocialMediaMetric, SocialPost } from "@/types/social";
import { RefreshCw, Sparkles, ExternalLink } from "lucide-react";

interface AccountAuditResult {
  measured_summary: string;
  highest_performing_posts: string[];
  highest_performing_reels: string[];
  best_performing_topics: string[];
  engagement_patterns: string[];
  weak_performing_content: string[];
  caption_effectiveness: string;
  content_consistency: string;
  content_gaps: string[];
  recommendations: string[];
}

export default function AccountAnalyticsPage() {
  const { activeBrand } = useBrand();
  const [range, setRange] = useState<"7d" | "30d" | "90d" | "custom">("30d");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [accounts, setAccounts] = useState<SocialAccount[]>([]);
  const [metrics, setMetrics] = useState<SocialMediaMetric[]>([]);
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [auditing, setAuditing] = useState(false);
  const [auditReport, setAuditReport] = useState<AccountAuditResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    if (!activeBrand) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        brandId: activeBrand.id,
        range,
      });
      if (range === "custom" && fromDate) qs.set("from", fromDate);
      if (range === "custom" && toDate) qs.set("to", toDate);

      const res = await fetch(`/api/social/analytics?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load analytics");
      setAccounts(json.accounts ?? []);
      setMetrics(json.metrics ?? []);
      setPosts(json.posts ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load analytics");
    } finally {
      setLoading(false);
    }
  }, [activeBrand, range, fromDate, toDate]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  async function handleSync() {
    if (!activeBrand) return;
    setSyncing(true);
    setError(null);
    try {
      const res = await fetch("/api/social/analytics/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brandId: activeBrand.id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Analytics sync failed");
      await loadAnalytics();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analytics sync failed");
    } finally {
      setSyncing(false);
    }
  }

  async function handleRunAudit() {
    if (!activeBrand) return;
    setAuditing(true);
    setError(null);
    try {
      const res = await fetch("/api/social/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brandId: activeBrand.id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "AI Account Audit failed");
      setAuditReport(json.audit);
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI Account Audit failed");
    } finally {
      setAuditing(false);
    }
  }

  const latestMetric = metrics[metrics.length - 1];
  const igAccount = accounts.find((a) => a.platform === "instagram");

  return (
    <AppShell
      title="Account Analytics & AI Auditor"
      subtitle={
        activeBrand
          ? `Real Meta Insights and AI performance audit for ${activeBrand.business_name}`
          : "Select a brand to view analytics"
      }
      actions={
        activeBrand && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={syncing}
              onClick={handleSync}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC] disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
              <span>{syncing ? "Syncing..." : "Sync Analytics"}</span>
            </button>
            <button
              type="button"
              disabled={auditing}
              onClick={handleRunAudit}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#3B82F6] px-3 py-2 text-xs font-medium text-white hover:bg-[#2563EB] disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{auditing ? "Auditing..." : "Run AI Account Audit"}</span>
            </button>
          </div>
        )
      }
    >
      {error && (
        <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#DC2626]">
          {error}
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
        <>
          {/* Date Filters */}
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white p-3">
            {(["7d", "30d", "90d", "custom"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                  range === r
                    ? "bg-[#1E3A5F] text-white"
                    : "bg-[#F8FAFC] text-[#64748B] hover:bg-[#E2E8F0]"
                }`}
              >
                {r === "custom" ? "Custom Range" : `Last ${r}`}
              </button>
            ))}
            {range === "custom" && (
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="rounded border border-[#E2E8F0] px-2 py-1 text-xs"
                />
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="rounded border border-[#E2E8F0] px-2 py-1 text-xs"
                />
              </div>
            )}
          </div>

          {!igAccount ? (
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 text-sm text-[#64748B]">
              No Instagram account connected yet. Go to{" "}
              <Link href="/social/accounts" className="text-[#3B82F6] underline">
                Connected Accounts
              </Link>{" "}
              to authorize via official Meta OAuth.
            </div>
          ) : loading ? (
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 text-sm text-[#64748B]">
              Loading metrics...
            </div>
          ) : (
            <>
              {/* Measured Metrics */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                {[
                  {
                    label: "Followers",
                    val: igAccount.followers_count ?? latestMetric?.followers_count ?? "N/A",
                  },
                  { label: "Reach", val: latestMetric?.reach ?? "N/A" },
                  { label: "Views", val: latestMetric?.views ?? "N/A" },
                  { label: "Total Engagement", val: latestMetric?.engagement ?? "N/A" },
                  { label: "Profile Views", val: latestMetric?.profile_views ?? "N/A" },
                ].map((m) => (
                  <div
                    key={m.label}
                    className="rounded-lg border border-[#E2E8F0] bg-white p-4"
                  >
                    <p className="text-xs text-[#64748B]">{m.label}</p>
                    <p className="mt-1 text-2xl font-semibold text-[#1E293B]">
                      {m.val}
                    </p>
                  </div>
                ))}
              </div>

              {/* AI Audit Report */}
              {auditReport && (
                <section className="space-y-4 rounded-lg border border-[#BFDBFE] bg-white p-5">
                  <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                    <h2 className="text-base font-semibold text-[#1E293B]">
                      AI Instagram Account Audit Report
                    </h2>
                    <StatusBadge label="Measured + AI Insights" variant="info" />
                  </div>
                  <p className="text-sm text-[#1E293B]">
                    <strong>Measured Summary:</strong> {auditReport.measured_summary}
                  </p>
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
                      <p className="font-semibold text-[#1E293B]">
                        Best-Performing Topics
                      </p>
                      <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[#475569]">
                        {auditReport.best_performing_topics.map((t, i) => (
                          <li key={i}>{t}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
                      <p className="font-semibold text-[#1E293B]">
                        Actionable Recommendations
                      </p>
                      <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[#475569]">
                        {auditReport.recommendations.map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </section>
              )}

              {/* Synced Posts */}
              <section className="rounded-lg border border-[#E2E8F0] bg-white">
                <div className="border-b border-[#E2E8F0] px-5 py-3">
                  <h2 className="text-sm font-semibold text-[#1E293B]">
                    Synced Posts &amp; Reels ({posts.length})
                  </h2>
                </div>
                {posts.length === 0 ? (
                  <div className="p-6 text-sm text-[#64748B]">
                    Click <strong>Sync Analytics</strong> above to fetch historical
                    posts and insights.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                          <th className="px-4 py-2.5 font-medium">Format</th>
                          <th className="px-4 py-2.5 font-medium">Caption</th>
                          <th className="px-4 py-2.5 font-medium">Reach</th>
                          <th className="px-4 py-2.5 font-medium">Likes</th>
                          <th className="px-4 py-2.5 font-medium">Comments</th>
                          <th className="px-4 py-2.5 font-medium">Saves</th>
                          <th className="px-4 py-2.5 font-medium">Link</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {posts.map((p) => (
                          <tr key={p.id}>
                            <td className="px-4 py-2.5 font-medium text-[#1E293B]">
                              {p.media_product_type || p.media_type}
                            </td>
                            <td className="max-w-xs truncate px-4 py-2.5 text-[#475569]">
                              {p.caption || "No caption"}
                            </td>
                            <td className="px-4 py-2.5">{p.reach ?? "N/A"}</td>
                            <td className="px-4 py-2.5">{p.likes ?? "N/A"}</td>
                            <td className="px-4 py-2.5">
                              {p.comments_count ?? "N/A"}
                            </td>
                            <td className="px-4 py-2.5">{p.saves ?? "N/A"}</td>
                            <td className="px-4 py-2.5">
                              {p.permalink && (
                                <a
                                  href={p.permalink}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-[#3B82F6] hover:underline"
                                >
                                  <span>View</span>
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}
        </>
      )}
    </AppShell>
  );
}

