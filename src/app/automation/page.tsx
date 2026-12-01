"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { TARGET_COUNTRIES } from "@/lib/constants";
import type { AutomationLog, Followup } from "@/types/database";
import { Play, RotateCcw, StopCircle, Clock } from "lucide-react";

interface AutomationData {
  settings: {
    daily_automation_enabled: boolean;
    daily_automation_time: string;
    automation_country: string;
    automation_city: string;
    automation_lead_limit: number;
  };
  logs: AutomationLog[];
  followups: Array<
    Followup & {
      leads?: {
        business_name: string;
        lead_status: string;
        email: string | null;
      } | null;
    }
  >;
}

export default function AutomationCenterPage() {
  const [data, setData] = useState<AutomationData | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function loadData() {
    setLoading(true);
    try {
      const res = await fetch("/api/automation");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load automation");
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load automation");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  async function handleRunNow() {
    setRunning(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/automation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "run_now" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Pipeline run failed");
      setNotice(
        `Pipeline completed: ${json.summary.discovered} discovered, ${json.summary.savedLeads} saved, ${json.summary.audited} audited, ${json.summary.draftsGenerated} drafts created.`
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Pipeline run failed");
      await loadData();
    } finally {
      setRunning(false);
    }
  }

  async function handleSaveSchedule(e: React.FormEvent) {
    e.preventDefault();
    if (!data) return;
    setError(null);
    setNotice(null);
    const res = await fetch("/api/automation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "toggle_daily",
        enabled: data.settings.daily_automation_enabled,
        time: data.settings.daily_automation_time,
        country: data.settings.automation_country,
        city: data.settings.automation_city,
        lead_limit: data.settings.automation_lead_limit,
      }),
    });
    if (res.ok) {
      setNotice("Daily automation schedule updated.");
    } else {
      const json = await res.json();
      setError(json.error || "Failed to update schedule");
    }
  }

  async function handleCancelRunning(logId: string) {
    await fetch("/api/automation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel_running", log_id: logId }),
    });
    await loadData();
  }

  return (
    <AppShell
      title="Automation Center"
      subtitle="Control the central AI workflow, daily backend schedule, follow-ups, and execution logs"
      actions={
        <button
          type="button"
          disabled={running}
          onClick={handleRunNow}
          className="inline-flex items-center gap-2 rounded-md bg-[#3B82F6] px-4 py-2 text-sm font-medium text-white hover:bg-[#2563EB] disabled:opacity-60"
        >
          <Play className="h-4 w-4" />
          <span>{running ? "Running Pipeline..." : "Run Full Pipeline Now"}</span>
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

      {loading || !data ? (
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 text-sm text-[#64748B]">
          Loading Automation Center...
        </div>
      ) : (
        <>
          {/* Daily Automation Schedule */}
          <form
            onSubmit={handleSaveSchedule}
            className="rounded-lg border border-[#E2E8F0] bg-white p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#1E293B]">
                  Daily Server-Side Automation
                </h2>
                <p className="text-xs text-[#64748B]">
                  Runs on the backend via /api/automation/cron without needing
                  the browser open.
                </p>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-[#1E293B]">
                <input
                  type="checkbox"
                  checked={data.settings.daily_automation_enabled}
                  onChange={(e) =>
                    setData({
                      ...data,
                      settings: {
                        ...data.settings,
                        daily_automation_enabled: e.target.checked,
                      },
                    })
                  }
                  className="h-4 w-4"
                />
                <span>Enable Daily Automation</span>
              </label>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                  Preferred Time (UTC)
                </label>
                <input
                  type="time"
                  value={data.settings.daily_automation_time}
                  onChange={(e) =>
                    setData({
                      ...data,
                      settings: {
                        ...data.settings,
                        daily_automation_time: e.target.value,
                      },
                    })
                  }
                  className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                  Target Country
                </label>
                <select
                  value={data.settings.automation_country}
                  onChange={(e) =>
                    setData({
                      ...data,
                      settings: {
                        ...data.settings,
                        automation_country: e.target.value,
                      },
                    })
                  }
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
                  Target City
                </label>
                <input
                  type="text"
                  value={data.settings.automation_city}
                  onChange={(e) =>
                    setData({
                      ...data,
                      settings: {
                        ...data.settings,
                        automation_city: e.target.value,
                      },
                    })
                  }
                  className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                  Daily Lead Limit
                </label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={data.settings.automation_lead_limit}
                  onChange={(e) =>
                    setData({
                      ...data,
                      settings: {
                        ...data.settings,
                        automation_lead_limit: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="submit"
                className="rounded-md bg-[#1E3A5F] px-4 py-2 text-sm font-medium text-white hover:bg-[#162D4A]"
              >
                Save Schedule
              </button>
            </div>
          </form>

          {/* Pending Follow-ups */}
          <section className="rounded-lg border border-[#E2E8F0] bg-white">
            <div className="flex items-center gap-2 border-b border-[#E2E8F0] px-5 py-3">
              <Clock className="h-4 w-4 text-[#3B82F6]" />
              <h2 className="text-sm font-semibold text-[#1E293B]">
                Scheduled Follow-up Reminders ({data.followups.length})
              </h2>
            </div>
            {data.followups.length === 0 ? (
              <div className="p-5 text-sm text-[#64748B]">
                No pending follow-ups scheduled.
              </div>
            ) : (
              <div className="divide-y divide-[#E2E8F0]">
                {data.followups.map((f) => (
                  <div
                    key={f.id}
                    className="flex items-center justify-between px-5 py-3 text-sm"
                  >
                    <div>
                      <p className="font-medium text-[#1E293B]">
                        {f.leads?.business_name ?? "Lead"}
                      </p>
                      <p className="text-xs text-[#64748B]">
                        Due: {new Date(f.followup_date).toLocaleDateString()} ·{" "}
                        {f.notes}
                      </p>
                    </div>
                    <StatusBadge label={f.followup_status} />
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Execution History */}
          <section className="rounded-lg border border-[#E2E8F0] bg-white">
            <div className="border-b border-[#E2E8F0] px-5 py-3">
              <h2 className="text-sm font-semibold text-[#1E293B]">
                Automation Execution History ({data.logs.length})
              </h2>
            </div>
            {data.logs.length === 0 ? (
              <div className="p-5 text-sm text-[#64748B]">
                No workflow executions recorded yet.
              </div>
            ) : (
              <div className="divide-y divide-[#E2E8F0]">
                {data.logs.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-wrap items-start justify-between gap-3 px-5 py-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-[#1E293B]">
                          {log.workflow_name}
                        </span>
                        <StatusBadge label={log.execution_status} />
                      </div>
                      <p className="mt-0.5 text-xs text-[#64748B]">
                        Agent: {log.agent_name} · Started:{" "}
                        {new Date(log.started_at).toLocaleString()}
                      </p>
                      {log.error_message && (
                        <p className="mt-1 text-xs text-[#DC2626]">
                          Error: {log.error_message}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {log.execution_status === "running" && (
                        <button
                          type="button"
                          onClick={() => handleCancelRunning(log.id)}
                          className="inline-flex items-center gap-1 rounded border border-[#FECACA] px-2.5 py-1 text-xs text-[#DC2626]"
                        >
                          <StopCircle className="h-3.5 w-3.5" />
                          <span>Stop</span>
                        </button>
                      )}
                      {log.execution_status === "failed" && (
                        <button
                          type="button"
                          onClick={handleRunNow}
                          className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] px-2.5 py-1 text-xs text-[#1E293B]"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Retry</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </AppShell>
  );
}

