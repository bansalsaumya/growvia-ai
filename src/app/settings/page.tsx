"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { CheckCircle2, AlertCircle, RefreshCw, ExternalLink } from "lucide-react";

interface SettingsPayload {
  profile: { id: string; full_name: string; email: string };
  settings: {
    ai_provider: "gemini" | "anthropic";
    daily_send_limit: number;
    max_followups_per_lead: number;
    auto_send_enabled: boolean;
    daily_automation_enabled: boolean;
    daily_automation_time: string;
    default_language: "en" | "hi";
    default_tone: "professional" | "friendly" | "short_direct" | "international";
  };
  integrations: {
    supabase: boolean;
    supabaseAdmin: boolean;
    gemini: boolean;
    anthropic: boolean;
    googlePlaces: boolean;
    googlePageSpeed: boolean;
    searchApi: boolean;
    searchProvider: string;
    googleOAuth: boolean;
    cronSecret: boolean;
  };
  googleConnection: {
    connected: boolean;
    email: string | null;
    scopes: string[];
  };
}

export default function SettingsPage() {
  const [data, setData] = useState<SettingsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<
    Record<string, { ok: boolean; message: string } | "testing">
  >({});

  async function loadSettings() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/settings");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load settings");
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load settings");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const gErr = params.get("google_error");
    const gOk = params.get("google_connected");
    if (gErr) setError(gErr);
    if (gOk) setNotice("Google account connected successfully.");
    loadSettings();
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!data) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: data.profile.full_name,
          ...data.settings,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save settings");
      setNotice("Settings saved successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setSaving(false);
    }
  }

  async function runIntegrationTest(integration: string) {
    setTestResults((prev) => ({ ...prev, [integration]: "testing" }));
    try {
      const res = await fetch("/api/settings/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ integration }),
      });
      const json = await res.json();
      setTestResults((prev) => ({
        ...prev,
        [integration]: {
          ok: Boolean(json.ok),
          message: json.ok ? json.message : json.error || "Connection failed",
        },
      }));
    } catch (err) {
      setTestResults((prev) => ({
        ...prev,
        [integration]: {
          ok: false,
          message: err instanceof Error ? err.message : "Request failed",
        },
      }));
    }
  }

  async function handleDisconnectGoogle() {
    await fetch("/api/auth/google/disconnect", { method: "POST" });
    await loadSettings();
  }

  return (
    <AppShell
      title="Settings"
      subtitle="Manage profile, AI provider, API integrations, Gmail/Calendar OAuth, and sending limits"
    >
      {loading && (
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 text-sm text-[#64748B]">
          Loading settings...
        </div>
      )}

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

      {data && (
        <form onSubmit={handleSave} className="space-y-6">
          {/* Profile & AI Provider */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-lg border border-[#E2E8F0] bg-white p-5">
              <h2 className="text-base font-semibold text-[#1E293B]">
                Owner Profile
              </h2>
              <div className="mt-4 space-y-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-[#1E293B]">
                    Full Name
                  </label>
                  <input
                    type="text"
                    value={data.profile.full_name}
                    onChange={(e) =>
                      setData({
                        ...data,
                        profile: { ...data.profile, full_name: e.target.value },
                      })
                    }
                    className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-[#1E293B]">
                    Account Email
                  </label>
                  <input
                    type="email"
                    disabled
                    value={data.profile.email}
                    className="w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm text-[#64748B]"
                  />
                </div>
              </div>
            </section>

            <section className="rounded-lg border border-[#E2E8F0] bg-white p-5">
              <h2 className="text-base font-semibold text-[#1E293B]">
                AI Provider &amp; Writer Defaults
              </h2>
              <div className="mt-4 space-y-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-[#1E293B]">
                    Active AI Provider
                  </label>
                  <select
                    value={data.settings.ai_provider}
                    onChange={(e) =>
                      setData({
                        ...data,
                        settings: {
                          ...data.settings,
                          ai_provider: e.target.value as "gemini" | "anthropic",
                        },
                      })
                    }
                    className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
                  >
                    <option value="gemini">Google Gemini API</option>
                    <option value="anthropic">Anthropic Claude API</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-sm font-medium text-[#1E293B]">
                      Default Language
                    </label>
                    <select
                      value={data.settings.default_language}
                      onChange={(e) =>
                        setData({
                          ...data,
                          settings: {
                            ...data.settings,
                            default_language: e.target.value as "en" | "hi",
                          },
                        })
                      }
                      className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
                    >
                      <option value="en">English</option>
                      <option value="hi">Hindi</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium text-[#1E293B]">
                      Default Tone
                    </label>
                    <select
                      value={data.settings.default_tone}
                      onChange={(e) =>
                        setData({
                          ...data,
                          settings: {
                            ...data.settings,
                            default_tone: e.target.value as
                              | "professional"
                              | "friendly"
                              | "short_direct"
                              | "international",
                          },
                        })
                      }
                      className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
                    >
                      <option value="professional">Professional</option>
                      <option value="friendly">Friendly</option>
                      <option value="short_direct">Short &amp; Direct</option>
                      <option value="international">
                        International Business
                      </option>
                    </select>
                  </div>
                </div>
              </div>
            </section>
          </div>

          {/* Sending Limits & Automation Preferences */}
          <section className="rounded-lg border border-[#E2E8F0] bg-white p-5">
            <h2 className="text-base font-semibold text-[#1E293B]">
              Outreach Safety &amp; Sending Limits
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-sm font-medium text-[#1E293B]">
                  Daily Email Sending Limit
                </label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={data.settings.daily_send_limit}
                  onChange={(e) =>
                    setData({
                      ...data,
                      settings: {
                        ...data.settings,
                        daily_send_limit: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-[#1E293B]">
                  Max Follow-ups per Lead
                </label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={data.settings.max_followups_per_lead}
                  onChange={(e) =>
                    setData({
                      ...data,
                      settings: {
                        ...data.settings,
                        max_followups_per_lead: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
                />
              </div>
              <div className="flex items-end">
                <label className="flex cursor-pointer items-center gap-2 rounded-md border border-[#E2E8F0] px-3 py-2 text-sm">
                  <input
                    type="checkbox"
                    checked={data.settings.auto_send_enabled}
                    onChange={(e) =>
                      setData({
                        ...data,
                        settings: {
                          ...data.settings,
                          auto_send_enabled: e.target.checked,
                        },
                      })
                    }
                    className="h-4 w-4"
                  />
                  <span>Enable Automatic Sending (Verified only)</span>
                </label>
              </div>
            </div>
            <div className="mt-4 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="rounded-md bg-[#3B82F6] px-4 py-2 text-sm font-medium text-white hover:bg-[#2563EB] disabled:opacity-60"
              >
                {saving ? "Saving..." : "Save Settings"}
              </button>
            </div>
          </section>

          {/* Gmail & Google Calendar OAuth */}
          <section className="rounded-lg border border-[#E2E8F0] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#1E293B]">
                  Gmail &amp; Google Calendar Connection (OAuth 2.0)
                </h2>
                <p className="mt-1 text-sm text-[#64748B]">
                  Required for sending approved emails, monitoring replies, and
                  booking discovery calls.
                </p>
              </div>
              <StatusBadge
                label={data.googleConnection.connected ? "connected" : "pending"}
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <div>
                {data.googleConnection.connected ? (
                  <p className="text-sm text-[#1E293B]">
                    Authorized Google Account:{" "}
                    <span className="font-medium">
                      {data.googleConnection.email ?? "Connected"}
                    </span>
                  </p>
                ) : (
                  <p className="text-sm text-[#64748B]">
                    {data.integrations.googleOAuth
                      ? "Google OAuth credentials are configured. Click Connect to authorize."
                      : "Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REDIRECT_URI in .env.local first."}
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                {data.googleConnection.connected ? (
                  <button
                    type="button"
                    onClick={handleDisconnectGoogle}
                    className="rounded-md border border-[#FECACA] bg-white px-3 py-1.5 text-sm font-medium text-[#DC2626] hover:bg-[#FEF2F2]"
                  >
                    Disconnect
                  </button>
                ) : (
                  <a
                    href="/api/auth/google"
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium text-white ${
                      data.integrations.googleOAuth
                        ? "bg-[#3B82F6] hover:bg-[#2563EB]"
                        : "pointer-events-none bg-[#94A3B8]"
                    }`}
                  >
                    <span>Connect Google Account</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </div>
          </section>

          {/* API Integration Status & Live Tests */}
          <section className="rounded-lg border border-[#E2E8F0] bg-white p-5">
            <h2 className="text-base font-semibold text-[#1E293B]">
              API Integration Status &amp; Verification
            </h2>
            <p className="mt-1 text-sm text-[#64748B]">
              Secret keys are stored only in server environment variables and
              are never displayed or saved in database tables.
            </p>

            <div className="mt-4 divide-y divide-[#E2E8F0] rounded-md border border-[#E2E8F0]">
              {[
                {
                  key: "supabase",
                  name: "Supabase PostgreSQL",
                  configured: data.integrations.supabase,
                },
                {
                  key: "gemini",
                  name: "Google Gemini API",
                  configured: data.integrations.gemini,
                },
                {
                  key: "anthropic",
                  name: "Anthropic Claude API",
                  configured: data.integrations.anthropic,
                },
                {
                  key: "google_places",
                  name: "Google Places API",
                  configured: data.integrations.googlePlaces,
                },
                {
                  key: "google_pagespeed",
                  name: "Google PageSpeed Insights API",
                  configured: data.integrations.googlePageSpeed,
                },
                {
                  key: "search_api",
                  name: `Web Search API (${data.integrations.searchProvider})`,
                  configured: data.integrations.searchApi,
                },
              ].map((item) => {
                const testState = testResults[item.key];
                return (
                  <div
                    key={item.key}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-[#1E293B]">
                          {item.name}
                        </span>
                        <StatusBadge
                          label={item.configured ? "configured" : "missing"}
                          variant={item.configured ? "info" : "warning"}
                        />
                      </div>
                      {testState && testState !== "testing" && (
                        <p
                          className={`mt-1 flex items-center gap-1 text-xs ${
                            testState.ok ? "text-[#16A34A]" : "text-[#DC2626]"
                          }`}
                        >
                          {testState.ok ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          ) : (
                            <AlertCircle className="h-3.5 w-3.5" />
                          )}
                          <span>{testState.message}</span>
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={testState === "testing"}
                      onClick={() => runIntegrationTest(item.key)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC] disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${
                          testState === "testing" ? "animate-spin" : ""
                        }`}
                      />
                      <span>
                        {testState === "testing"
                          ? "Testing..."
                          : "Test Connection"}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </form>
      )}
    </AppShell>
  );
}

