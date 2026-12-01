"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";

interface ReportPayload {
  period: "daily" | "weekly";
  since: string;
  generatedAt: string;
  report: {
    leadsDiscovered: number;
    verifiedLeads: number;
    websitesAudited: number;
    highPriorityLeads: number;
    messagesGenerated: number;
    emailsSent: number;
    repliesReceived: number;
    interestedLeads: number;
    meetingsBooked: number;
    clientsConverted: number;
    agentStats: Record<string, { completed: number; failed: number }>;
  };
}

export default function ReportsPage() {
  const [period, setPeriod] = useState<"daily" | "weekly">("daily");
  const [data, setData] = useState<ReportPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/reports?period=${period}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Failed to load report");
        setData(json);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load report");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [period]);

  const metrics = data
    ? [
        { label: "Leads Discovered", value: data.report.leadsDiscovered },
        { label: "Verified Leads", value: data.report.verifiedLeads },
        { label: "Websites Audited", value: data.report.websitesAudited },
        { label: "High-Priority Leads", value: data.report.highPriorityLeads },
        { label: "Messages Generated", value: data.report.messagesGenerated },
        { label: "Emails Sent", value: data.report.emailsSent },
        { label: "Replies Received", value: data.report.repliesReceived },
        { label: "Interested Leads", value: data.report.interestedLeads },
        { label: "Meetings Booked", value: data.report.meetingsBooked },
        { label: "Clients Converted", value: data.report.clientsConverted },
      ]
    : [];

  return (
    <AppShell
      title="Reports"
      subtitle="Real database metrics for daily and weekly outreach, conversions, and agent performance"
      actions={
        <div className="flex rounded-md border border-[#E2E8F0] bg-white p-0.5">
          {(["daily", "weekly"] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              className={`rounded px-3 py-1 text-xs font-medium capitalize ${
                period === p
                  ? "bg-[#1E3A5F] text-white"
                  : "text-[#64748B] hover:text-[#1E293B]"
              }`}
            >
              {p} Report
            </button>
          ))}
        </div>
      }
    >
      {error && (
        <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#DC2626]">
          {error}
        </div>
      )}

      {loading || !data ? (
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 text-sm text-[#64748B]">
          Generating report from PostgreSQL records...
        </div>
      ) : (
        <>
          <div className="text-xs text-[#64748B]">
            Window: {new Date(data.since).toLocaleString()} —{" "}
            {new Date(data.generatedAt).toLocaleString()}
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
            {metrics.map((m) => (
              <div
                key={m.label}
                className="rounded-lg border border-[#E2E8F0] bg-white p-4"
              >
                <p className="text-xs font-medium text-[#64748B]">{m.label}</p>
                <p className="mt-1 text-2xl font-semibold text-[#1E293B]">
                  {m.value}
                </p>
              </div>
            ))}
          </div>

          <section className="rounded-lg border border-[#E2E8F0] bg-white p-5">
            <h2 className="text-base font-semibold text-[#1E293B]">
              Agent Performance Breakdown
            </h2>
            {Object.keys(data.report.agentStats).length === 0 ? (
              <p className="mt-3 text-sm text-[#64748B]">
                No agent runs recorded in this {period} window.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-xs text-[#64748B]">
                      <th className="pb-2 font-medium">Agent</th>
                      <th className="pb-2 font-medium">Completed Runs</th>
                      <th className="pb-2 font-medium">Failed Runs</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {Object.entries(data.report.agentStats).map(
                      ([agent, counts]) => (
                        <tr key={agent}>
                          <td className="py-2.5 font-medium text-[#1E293B]">
                            {agent}
                          </td>
                          <td className="py-2.5 text-[#16A34A]">
                            {counts.completed}
                          </td>
                          <td className="py-2.5 text-[#DC2626]">
                            {counts.failed}
                          </td>
                        </tr>
                      )
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </AppShell>
  );
}

