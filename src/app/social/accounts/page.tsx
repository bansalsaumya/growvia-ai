"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { useBrand } from "@/components/BrandContext";
import { StatusBadge } from "@/components/StatusBadge";
import type { SocialAccount } from "@/types/social";
import { Link2, RefreshCw, Unlink, ShieldCheck, AlertTriangle } from "lucide-react";

function ConnectedAccountsInner() {
  const { activeBrand } = useBrand();
  const searchParams = useSearchParams();
  const metaConnected = searchParams.get("meta_connected");
  const metaError = searchParams.get("meta_error");

  const [accounts, setAccounts] = useState<SocialAccount[]>([]);
  const [metaConfigured, setMetaConfigured] = useState(false);
  const [facebookScopes, setFacebookScopes] = useState<string[]>([]);
  const [instagramScopes, setInstagramScopes] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(metaError);
  const [notice, setNotice] = useState<string | null>(
    metaConnected ? "Meta account connected successfully." : null
  );

  const loadAccounts = useCallback(async () => {
    if (!activeBrand) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(
        `/api/social/accounts?brandId=${encodeURIComponent(activeBrand.id)}`
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load accounts");
      setAccounts(json.accounts ?? []);
      setMetaConfigured(Boolean(json.metaConfigured));
      setFacebookScopes(json.facebookScopes ?? []);
      setInstagramScopes(json.instagramScopes ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load accounts");
    } finally {
      setLoading(false);
    }
  }, [activeBrand]);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  async function handleDisconnect(accountId: string) {
    if (!window.confirm("Disconnect this social account and delete stored tokens?")) {
      return;
    }
    setError(null);
    try {
      const res = await fetch(
        `/api/social/accounts?accountId=${encodeURIComponent(accountId)}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to disconnect");
      setNotice("Account disconnected and credentials removed.");
      await loadAccounts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to disconnect");
    }
  }

  async function handleSyncNow() {
    if (!activeBrand) return;
    setSyncing(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/social/analytics/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brandId: activeBrand.id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Sync failed");
      setNotice(`Synced ${json.syncedPosts} posts and latest insights.`);
      await loadAccounts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  }

  return (
    <AppShell
      title="Connected Accounts"
      subtitle={
        activeBrand
          ? `Official Meta OAuth connections for ${activeBrand.business_name}`
          : "Select a client brand to connect Instagram or Facebook"
      }
    >
      {!activeBrand ? (
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 text-sm text-[#64748B]">
          Please create or select a client brand in{" "}
          <Link href="/social/brands" className="text-[#3B82F6] underline">
            Client Brands
          </Link>{" "}
          first.
        </div>
      ) : (
        <>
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

          {/* Meta Configuration Status & OAuth Buttons */}
          <section className="rounded-lg border border-[#E2E8F0] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#1E293B]">
                  Connect Official Meta Accounts
                </h2>
                <p className="text-xs text-[#64748B]">
                  Uses official Meta OAuth 2.0. Never asks for Instagram
                  passwords. Only Professional (Business / Creator) accounts are
                  supported by Meta APIs.
                </p>
              </div>
              <StatusBadge
                label={metaConfigured ? "Meta App Configured" : "Meta App Needed"}
                variant={metaConfigured ? "success" : "warning"}
              />
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                <h3 className="text-sm font-semibold text-[#1E293B]">
                  Option 1: Connect Instagram (Instagram Login)
                </h3>
                <p className="mt-1 text-xs text-[#64748B]">
                  Direct OAuth for Instagram Professional (Business / Creator)
                  accounts without requiring a Facebook Page.
                </p>
                <p className="mt-2 text-[11px] text-[#64748B]">
                  Scopes: {instagramScopes.join(", ")}
                </p>
                <a
                  href={`/api/social/auth/meta?brandId=${encodeURIComponent(
                    activeBrand.id
                  )}&method=instagram_login`}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-[#1E3A5F] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#162D4A]"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  <span>Connect Instagram</span>
                </a>
              </div>

              <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                <h3 className="text-sm font-semibold text-[#1E293B]">
                  Option 2: Connect Facebook + Instagram (Facebook Login)
                </h3>
                <p className="mt-1 text-xs text-[#64748B]">
                  Recommended when your Instagram Business account is linked to
                  a Facebook Page (supports both FB Page &amp; IG Graph API).
                </p>
                <p className="mt-2 text-[11px] text-[#64748B]">
                  Scopes: {facebookScopes.join(", ")}
                </p>
                <a
                  href={`/api/social/auth/meta?brandId=${encodeURIComponent(
                    activeBrand.id
                  )}&method=facebook_login`}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-[#3B82F6] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#2563EB]"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  <span>Connect Facebook</span>
                </a>
              </div>
            </div>
          </section>

          {/* Connected Accounts List */}
          <section className="rounded-lg border border-[#E2E8F0] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
              <h2 className="text-base font-semibold text-[#1E293B]">
                Connected Accounts for {activeBrand.business_name}
              </h2>
              {accounts.length > 0 && (
                <button
                  type="button"
                  disabled={syncing}
                  onClick={handleSyncNow}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC] disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
                  <span>{syncing ? "Syncing..." : "Sync Now"}</span>
                </button>
              )}
            </div>

            {loading ? (
              <p className="mt-4 text-sm text-[#64748B]">Loading accounts...</p>
            ) : accounts.length === 0 ? (
              <p className="mt-4 text-sm text-[#64748B]">
                No accounts connected yet for this brand.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {accounts.map((acc) => (
                  <div
                    key={acc.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#E2E8F0] p-4"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold capitalize text-[#1E293B]">
                          {acc.platform}: {acc.username || acc.account_name}
                        </span>
                        <StatusBadge
                          label={acc.connection_status}
                          variant={
                            acc.connection_status === "connected"
                              ? "success"
                              : "warning"
                          }
                        />
                      </div>
                      <p className="mt-1 text-xs text-[#64748B]">
                        Type: {acc.account_type} · Method: {acc.login_method} ·
                        Followers: {acc.followers_count ?? "N/A"}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#64748B]">
                        Token expires:{" "}
                        {acc.token_expires_at
                          ? new Date(acc.token_expires_at).toLocaleDateString()
                          : "Unknown"}{" "}
                        · Last synced:{" "}
                        {acc.last_synced_at
                          ? new Date(acc.last_synced_at).toLocaleString()
                          : "Never"}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <a
                        href={`/api/social/auth/meta?brandId=${encodeURIComponent(
                          activeBrand.id
                        )}&method=${acc.login_method}`}
                        className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] px-2.5 py-1.5 text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC]"
                      >
                        <ShieldCheck className="h-3.5 w-3.5 text-[#3B82F6]" />
                        <span>Reauthorize</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => handleDisconnect(acc.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-1.5 text-xs font-medium text-[#DC2626] hover:bg-[#FEE2E2]"
                      >
                        <Unlink className="h-3.5 w-3.5" />
                        <span>Disconnect</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Meta Developer Setup Guide */}
          {!metaConfigured && (
            <section className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-5 text-xs text-[#92400E]">
              <div className="flex items-center gap-2 font-semibold text-sm">
                <AlertTriangle className="h-4 w-4" />
                <span>Meta Developer App Setup Instructions</span>
              </div>
              <ol className="mt-2 list-decimal space-y-1.5 pl-5">
                <li>
                  Create a Business App at{" "}
                  <strong>developers.facebook.com</strong> and add{" "}
                  <strong>Instagram</strong> &amp; <strong>Facebook Login</strong>{" "}
                  products.
                </li>
                <li>
                  Set OAuth Redirect URI to:{" "}
                  <code>
                    https://growvia-ai-app.vercel.app/api/social/auth/meta/callback
                  </code>
                </li>
                <li>
                  Add <code>META_APP_ID</code>, <code>META_APP_SECRET</code>,{" "}
                  <code>META_REDIRECT_URI</code>, and{" "}
                  <code>SOCIAL_TOKEN_ENCRYPTION_KEY</code> in Vercel Environment
                  Variables and redeploy.
                </li>
                <li>
                  For live client accounts outside your App Tester roles, Meta
                  App Review (and Business Verification for advanced permissions)
                  is required for publishing and insights scopes.
                </li>
              </ol>
            </section>
          )}
        </>
      )}
    </AppShell>
  );
}

export default function ConnectedAccountsPage() {
  return (
    <Suspense
      fallback={
        <AppShell title="Connected Accounts">
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 text-sm text-[#64748B]">
            Loading connected accounts...
          </div>
        </AppShell>
      }
    >
      <ConnectedAccountsInner />
    </Suspense>
  );
}

