"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { ArrowRight, Search, Globe, PenTool, Handshake } from "lucide-react";

interface DashboardData {
  stats: {
    totalLeads: number;
    verifiedLeads: number;
    auditedWebsites: number;
    highPriorityLeads: number;
    messagesGenerated: number;
    emailsSent: number;
    repliesReceived: number;
    meetingsBooked: number;
  };
  recentLeads: Array<{
    id: string;
    business_name: string;
    industry: string;
    city: string;
    country: string;
    lead_score: number;
    lead_status: string;
    verification_status: string;
    discovered_at: string;
  }>;
  recentLogs: Array<{
    id: string;
    workflow_name: string;
    agent_name: string;
    execution_status: string;
    started_at: string;
    error_message: string | null;
  }>;
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/dashboard");
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Failed to load dashboard");
        setData(json);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load dashboard");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const statCards = data
    ? [
        { label: "Total Leads", value: data.stats.totalLeads },
        { label: "Verified Leads", value: data.stats.verifiedLeads },
        { label: "Audited Websites", value: data.stats.auditedWebsites },
        { label: "High Priority Leads", value: data.stats.highPriorityLeads },
        { label: "Messages Generated", value: data.stats.messagesGenerated },
        { label: "Emails Sent", value: data.stats.emailsSent },
        { label: "Replies Received", value: data.stats.repliesReceived },
        { label: "Meetings Booked", value: data.stats.meetingsBooked },
      ]
    : [];

  return (
    <AppShell
      title="Dashboard"
      subtitle="Overview of your AI freelance team, pipeline, and outreach activity"
      actions={
        <Link
          href="/lead-hunter"
          className="inline-flex items-center gap-1.5 rounded-md bg-[#3B82F6] px-3.5 py-2 text-sm font-medium text-white hover:bg-[#2563EB]"
        >
          <Search className="h-4 w-4" />
          <span>Find Leads</span>
        </Link>
      }
    >
      {error && (
        <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#DC2626]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 text-sm text-[#64748B]">
          Loading dashboard metrics from database...
        </div>
      ) : (
        data && (
          <>
            {/* 8 Metric Cards */}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {statCards.map((card) => (
                <div
                  key={card.label}
                  className="rounded-lg border border-[#E2E8F0] bg-white p-4"
                >
                  <p className="text-xs font-medium text-[#64748B]">
                    {card.label}
                  </p>
                  <p className="mt-1 text-2xl font-semibold text-[#1E293B]">
                    {card.value}
                  </p>
                </div>
              ))}
            </div>

            {/* Workflow Overview / Four AI Employees */}
            <section className="rounded-lg border border-[#E2E8F0] bg-white p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#1E293B]">
                  AI Freelance Team &amp; Workflow
                </h2>
                <Link
                  href="/automation"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#3B82F6] hover:underline"
                >
                  <span>Open Automation Center</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  {
                    name: "1. AI Lead Hunter",
                    desc: "Discover & verify businesses",
                    href: "/lead-hunter",
                    icon: Search,
                  },
                  {
                    name: "2. AI Website Auditor",
                    desc: "PageSpeed, SEO & mobile checks",
                    href: "/website-auditor",
                    icon: Globe,
                  },
                  {
                    name: "3. AI Writer",
                    desc: "Personalized outreach & proposals",
                    href: "/ai-writer",
                    icon: PenTool,
                  },
                  {
                    name: "4. AI Closer",
                    desc: "Replies, objections & meetings",
                    href: "/ai-closer",
                    icon: Handshake,
                  },
                ].map((agent) => {
                  const Icon = agent.icon;
                  return (
                    <Link
                      key={agent.name}
                      href={agent.href}
                      className="flex items-start gap-3 rounded-md border border-[#E2E8F0] p-3.5 transition-colors hover:border-[#3B82F6] hover:bg-[#F8FAFC]"
                    >
                      <div className="rounded bg-[#EFF6FF] p-2 text-[#3B82F6]">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-[#1E293B]">
                          {agent.name}
                        </p>
                        <p className="text-xs text-[#64748B]">{agent.desc}</p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>

            {/* Recent Leads & Recent Activities */}
            <div className="grid gap-6 lg:grid-cols-2">
              <section className="rounded-lg border border-[#E2E8F0] bg-white p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-[#1E293B]">
                    Recent Leads
                  </h2>
                  <Link
                    href="/leads"
                    className="text-xs font-medium text-[#3B82F6] hover:underline"
                  >
                    View all
                  </Link>
                </div>
                {data.recentLeads.length === 0 ? (
                  <p className="mt-4 text-sm text-[#64748B]">
                    No leads discovered yet. Start a search in AI Lead Hunter.
                  </p>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#E2E8F0] text-xs text-[#64748B]">
                          <th className="pb-2 font-medium">Business</th>
                          <th className="pb-2 font-medium">Score</th>
                          <th className="pb-2 font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {data.recentLeads.map((lead) => (
                          <tr key={lead.id}>
                            <td className="py-2.5">
                              <p className="font-medium text-[#1E293B]">
                                {lead.business_name}
                              </p>
                              <p className="text-xs text-[#64748B]">
                                {lead.industry} ·{" "}
                                {lead.city ? `${lead.city}, ` : ""}
                                {lead.country}
                              </p>
                            </td>
                            <td className="py-2.5 font-medium text-[#1E293B]">
                              {lead.lead_score}
                            </td>
                            <td className="py-2.5">
                              <StatusBadge label={lead.lead_status} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section className="rounded-lg border border-[#E2E8F0] bg-white p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-[#1E293B]">
                    Recent Agent Activity
                  </h2>
                  <Link
                    href="/automation"
                    className="text-xs font-medium text-[#3B82F6] hover:underline"
                  >
                    View logs
                  </Link>
                </div>
                {data.recentLogs.length === 0 ? (
                  <p className="mt-4 text-sm text-[#64748B]">
                    No automation or agent runs recorded yet.
                  </p>
                ) : (
                  <div className="mt-4 divide-y divide-[#E2E8F0]">
                    {data.recentLogs.map((log) => (
                      <div
                        key={log.id}
                        className="flex items-start justify-between gap-3 py-2.5"
                      >
                        <div>
                          <p className="text-sm font-medium text-[#1E293B]">
                            {log.workflow_name}
                          </p>
                          <p className="text-xs text-[#64748B]">
                            Agent: {log.agent_name} ·{" "}
                            {new Date(log.started_at).toLocaleString()}
                          </p>
                          {log.error_message && (
                            <p className="mt-0.5 text-xs text-[#DC2626]">
                              {log.error_message}
                            </p>
                          )}
                        </div>
                        <StatusBadge label={log.execution_status} />
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </>
        )
      )}
    </AppShell>
  );
}

