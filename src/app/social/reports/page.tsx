"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { useBrand } from "@/components/BrandContext";
import { exportSocialReportPdf } from "@/lib/pdf/export";
import { FileBarChart, Download, Sparkles } from "lucide-react";

interface SocialReportRow {
  id: string;
  report_period: string;
  date_from: string;
  date_to: string;
  metrics_summary_json: Record<string, unknown>;
  ai_observations: string;
  recommendations: string[];
  created_at: string;
}

export default function SocialReportsPage() {
  const { activeBrand } = useBrand();
  const [reports, setReports] = useState<SocialReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    if (!activeBrand) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(
        `/api/social/reports?brandId=${encodeURIComponent(activeBrand.id)}`
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load reports");
      setReports(json.reports ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load reports");
    } finally {
      setLoading(false);
    }
  }, [activeBrand]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  async function handleGenerateReport() {
    if (!activeBrand) return;
    setGenerating(true);
    setError(null);
    try {
      const res = await fetch("/api/social/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brandId: activeBrand.id, reportPeriod: "Monthly" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Report generation failed");
      setReports((prev) => [json.report, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Report generation failed");
    } finally {
      setGenerating(false);
    }
  }

  return (
    <AppShell
      title="Social Performance Reports"
      subtitle={
        activeBrand
          ? `Branded monthly client reports with PDF export for ${activeBrand.business_name}`
          : "Select a brand to generate reports"
      }
      actions={
        activeBrand && (
          <button
            type="button"
            disabled={generating}
            onClick={handleGenerateReport}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#3B82F6] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#2563EB] disabled:opacity-60"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{generating ? "Generating..." : "Generate Monthly Report"}</span>
          </button>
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
      ) : loading ? (
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 text-sm text-[#64748B]">
          Loading reports...
        </div>
      ) : reports.length === 0 ? (
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 text-sm text-[#64748B]">
          No social reports generated yet. Click{" "}
          <strong>Generate Monthly Report</strong> above.
        </div>
      ) : (
        <div className="space-y-4">
          {reports.map((r) => (
            <section
              key={r.id}
              className="rounded-lg border border-[#E2E8F0] bg-white p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
                <div className="flex items-center gap-2">
                  <FileBarChart className="h-4 w-4 text-[#3B82F6]" />
                  <div>
                    <h2 className="text-sm font-semibold text-[#1E293B]">
                      {activeBrand.business_name} — {r.report_period} Report
                    </h2>
                    <p className="text-xs text-[#64748B]">
                      {r.date_from} to {r.date_to}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => exportSocialReportPdf(r, activeBrand)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] px-3 py-1.5 text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export PDF</span>
                </button>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-4 text-xs">
                <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <span className="text-[#64748B]">Posts Tracked</span>
                  <p className="mt-1 text-lg font-semibold text-[#1E293B]">
                    {String(r.metrics_summary_json?.postsCount ?? 0)}
                  </p>
                </div>
                <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <span className="text-[#64748B]">Total Reach</span>
                  <p className="mt-1 text-lg font-semibold text-[#1E293B]">
                    {String(r.metrics_summary_json?.totalReach ?? "N/A")}
                  </p>
                </div>
                <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <span className="text-[#64748B]">Engagement</span>
                  <p className="mt-1 text-lg font-semibold text-[#1E293B]">
                    {String(r.metrics_summary_json?.totalEngagement ?? 0)}
                  </p>
                </div>
                <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <span className="text-[#64748B]">Enquiries</span>
                  <p className="mt-1 text-lg font-semibold text-[#1E293B]">
                    {String(r.metrics_summary_json?.enquiriesCount ?? 0)}
                  </p>
                </div>
              </div>

              <p className="mt-4 text-xs text-[#1E293B]">
                <strong>Observations:</strong> {r.ai_observations}
              </p>

              {r.recommendations?.length > 0 && (
                <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-[#475569]">
                  {r.recommendations.map((rec, idx) => (
                    <li key={idx}>{rec}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      )}
    </AppShell>
  );
}
