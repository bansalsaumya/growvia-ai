"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { useBrand } from "@/components/BrandContext";
import { StatusBadge } from "@/components/StatusBadge";
import { PauseCircle, PlayCircle, Save, DollarSign } from "lucide-react";

interface RulesState {
  daily_analytics_sync: boolean;
  weekly_idea_generation: boolean;
  monthly_calendar_generation: boolean;
  draft_content_generation: boolean;
  approved_content_publishing: boolean;
  comment_reply_suggestions: boolean;
  lead_capture: boolean;
  weekly_reports: boolean;
  monthly_reports: boolean;
  global_paused: boolean;
}

const TOGGLE_ITEMS: Array<{ key: keyof RulesState; label: string; desc: string }> = [
  {
    key: "daily_analytics_sync",
    label: "Daily Analytics Synchronization",
    desc: "Sync real Meta post & account insights daily when connected.",
  },
  {
    key: "weekly_idea_generation",
    label: "Weekly Content Idea Generation",
    desc: "Generate new product & educational ideas every week.",
  },
  {
    key: "monthly_calendar_generation",
    label: "Monthly Content Calendar Generation",
    desc: "Plan upcoming month posts, carousels, and reels.",
  },
  {
    key: "draft_content_generation",
    label: "Draft Content Generation",
    desc: "Prepare captions and creative drafts in Review Queue.",
  },
  {
    key: "approved_content_publishing",
    label: "Approved Content Publishing",
    desc: "Automatically publish ONLY explicitly approved & scheduled items.",
  },
  {
    key: "comment_reply_suggestions",
    label: "Comment Reply Suggestions",
    desc: "Classify new comments and draft suggested replies for approval.",
  },
  {
    key: "lead_capture",
    label: "Business Enquiry Lead Capture",
    desc: "Add genuine product/price enquiries to Growvia Leads CRM.",
  },
  {
    key: "weekly_reports",
    label: "Weekly Reports",
    desc: "Compile weekly performance summaries.",
  },
  {
    key: "monthly_reports",
    label: "Monthly Client Reports",
    desc: "Compile monthly client-ready performance reports.",
  },
];

export default function SocialAutomationPage() {
  const { activeBrand } = useBrand();
  const [rules, setRules] = useState<RulesState>({
    daily_analytics_sync: false,
    weekly_idea_generation: false,
    monthly_calendar_generation: false,
    draft_content_generation: false,
    approved_content_publishing: false,
    comment_reply_suggestions: false,
    lead_capture: false,
    weekly_reports: false,
    monthly_reports: false,
    global_paused: false,
  });
  const [logs, setLogs] = useState<
    Array<{
      id: string;
      workflow_name: string;
      execution_status: string;
      started_at: string;
    }>
  >([]);
  const [costSummary, setCostSummary] = useState<{
    geminiOperations: number;
    storageMb: number;
    estimatedCostUsd: number;
    configuredProviders: Record<string, boolean>;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!activeBrand) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(
        `/api/social/automation?brandId=${encodeURIComponent(activeBrand.id)}`
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load automation");
      if (json.rules) setRules(json.rules);
      setLogs(json.logs ?? []);
      setCostSummary(json.costSummary ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load automation");
    } finally {
      setLoading(false);
    }
  }, [activeBrand]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function saveRules(nextRules: RulesState) {
    if (!activeBrand) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/social/automation", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brandId: activeBrand.id, ...nextRules }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save rules");
      setRules(json.rules);
      setNotice("Automation rules updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save rules");
    } finally {
      setSaving(false);
    }
  }

  async function handleRunNow() {
    if (!activeBrand) return;
    setRunning(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/social/automation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brandId: activeBrand.id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Automation run failed");
      setNotice(`Run complete · Published due approved jobs: ${json.publishedJobs}`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Automation run failed");
    } finally {
      setRunning(false);
    }
  }

  return (
    <AppShell
      title="Social Automation & Cost Control"
      subtitle={
        activeBrand
          ? `Per-brand automation toggles and API usage tracking for ${activeBrand.business_name}`
          : "Select a brand to configure automation"
      }
      actions={
        activeBrand && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const next = { ...rules, global_paused: !rules.global_paused };
                setRules(next);
                saveRules(next);
              }}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium ${
                rules.global_paused
                  ? "bg-[#16A34A] text-white"
                  : "border border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]"
              }`}
            >
              <PauseCircle className="h-3.5 w-3.5" />
              <span>
                {rules.global_paused
                  ? "Resume All Automations"
                  : "Pause All Automations"}
              </span>
            </button>
            <button
              type="button"
              disabled={running || rules.global_paused}
              onClick={handleRunNow}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#3B82F6] px-3 py-2 text-xs font-medium text-white hover:bg-[#2563EB] disabled:opacity-50"
            >
              <PlayCircle className="h-3.5 w-3.5" />
              <span>{running ? "Running..." : "Run Due Jobs Now"}</span>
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
      {notice && (
        <div className="rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-sm text-[#15803D]">
          {notice}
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
          Loading automation settings...
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Toggles */}
          <section className="space-y-3 rounded-lg border border-[#E2E8F0] bg-white p-5 lg:col-span-2">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h2 className="text-base font-semibold text-[#1E293B]">
                Workflow Toggles
              </h2>
              <button
                type="button"
                disabled={saving}
                onClick={() => saveRules(rules)}
                className="inline-flex items-center gap-1.5 rounded bg-[#1E3A5F] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#162D4A]"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{saving ? "Saving..." : "Save Toggles"}</span>
              </button>
            </div>

            <div className="divide-y divide-[#E2E8F0]">
              {TOGGLE_ITEMS.map((item) => (
                <label
                  key={item.key}
                  className="flex cursor-pointer items-center justify-between gap-4 py-3"
                >
                  <div>
                    <p className="text-sm font-medium text-[#1E293B]">
                      {item.label}
                    </p>
                    <p className="text-xs text-[#64748B]">{item.desc}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(rules[item.key])}
                    onChange={(e) =>
                      setRules((prev) => ({
                        ...prev,
                        [item.key]: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-[#3B82F6]"
                  />
                </label>
              ))}
            </div>
          </section>

          {/* Cost Control & Logs */}
          <aside className="space-y-4">
            {costSummary && (
              <section className="rounded-lg border border-[#E2E8F0] bg-white p-5 text-xs">
                <div className="flex items-center gap-2">
                  <DollarSign className="h-4 w-4 text-[#16A34A]" />
                  <h2 className="text-sm font-semibold text-[#1E293B]">
                    API Usage &amp; Cost Control
                  </h2>
                </div>
                <div className="mt-3 space-y-2">
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">Gemini AI Operations:</span>
                    <span className="font-semibold text-[#1E293B]">
                      {costSummary.geminiOperations}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">Brand Media Storage:</span>
                    <span className="font-semibold text-[#1E293B]">
                      {costSummary.storageMb} MB
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">Estimated Paid Spend:</span>
                    <span className="font-semibold text-[#1E293B]">
                      ${costSummary.estimatedCostUsd}
                    </span>
                  </div>
                </div>
                <div className="mt-3 border-t border-[#E2E8F0] pt-3 space-y-1.5">
                  <p className="font-semibold text-[#1E293B]">
                    Provider Modes (Defaults to Free/Low-Cost)
                  </p>
                  <p className="text-[#64748B]">
                    Post &amp; Reel Builders run in free local Canvas mode by
                    default. Paid image/video APIs remain disabled unless you add
                    credentials.
                  </p>
                </div>
              </section>
            )}

            <section className="rounded-lg border border-[#E2E8F0] bg-white p-5 text-xs">
              <h2 className="text-sm font-semibold text-[#1E293B]">
                Execution Logs ({logs.length})
              </h2>
              {logs.length === 0 ? (
                <p className="mt-2 text-[#64748B]">No runs recorded yet.</p>
              ) : (
                <div className="mt-2 space-y-2">
                  {logs.slice(0, 8).map((l) => (
                    <div
                      key={l.id}
                      className="flex items-center justify-between border-b border-[#E2E8F0] pb-1.5"
                    >
                      <span>{new Date(l.started_at).toLocaleString()}</span>
                      <StatusBadge label={l.execution_status} />
                    </div>
                  ))}
                </div>
              )}
            </section>
          </aside>
        </div>
      )}
    </AppShell>
  );
}
