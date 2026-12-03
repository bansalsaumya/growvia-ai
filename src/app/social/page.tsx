"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { useBrand } from "@/components/BrandContext";
import { StatusBadge } from "@/components/StatusBadge";
import type { SocialModuleStatus } from "@/types/social";
import {
  Building2,
  Link2,
  Brain,
  Lightbulb,
  CalendarDays,
  CheckCircle2,
  Circle,
  AlertCircle,
  ArrowRight,
} from "lucide-react";

interface BrandSummary {
  accounts: Array<{
    id: string;
    platform: string;
    connection_status: string;
    username: string;
    followers_count: number | null;
    last_synced_at: string | null;
  }>;
  hasConnectedAccount: boolean;
  hasBrandBrain: boolean;
  brandBrainApproved: boolean;
  ideasCount: number;
  pendingApprovals: number;
  scheduledCount: number;
  publishedCount: number;
  enquiriesCount: number;
}

export default function SocialDashboardPage() {
  const { activeBrand, brands, schemaMissing } = useBrand();
  const [envStatus, setEnvStatus] = useState<SocialModuleStatus | null>(null);
  const [summary, setSummary] = useState<BrandSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const query = activeBrand ? `?brandId=${encodeURIComponent(activeBrand.id)}` : "";
        const res = await fetch(`/api/social/status${query}`);
        if (res.ok) {
          const json = await res.json();
          if (!cancelled) {
            setEnvStatus(json.envStatus ?? null);
            setSummary(json.brandSummary ?? null);
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [activeBrand]);

  const wizardSteps = [
    {
      title: "1. Create or Select Client Brand",
      done: brands.length > 0,
      href: "/social/brands",
      desc: activeBrand
        ? `Active brand: ${activeBrand.business_name}`
        : "Add Aarohi Enterprise or create a custom client brand.",
      icon: Building2,
    },
    {
      title: "2. Connect Instagram / Facebook (Official Meta API)",
      done: Boolean(summary?.hasConnectedAccount),
      href: "/social/accounts",
      desc: summary?.hasConnectedAccount
        ? "Official Meta account connected."
        : envStatus?.metaConfigured
          ? "Meta App configured — ready to authorize."
          : "Requires Meta Developer App credentials (META_APP_ID, META_APP_SECRET).",
      icon: Link2,
    },
    {
      title: "3. Build & Approve AI Brand Brain",
      done: Boolean(summary?.brandBrainApproved),
      href: "/social/brand-brain",
      desc: summary?.hasBrandBrain
        ? summary.brandBrainApproved
          ? "Approved brand knowledge ready."
          : "Brand brain drafted — review and approve."
        : "Analyze website & positioning with Gemini AI.",
      icon: Brain,
    },
    {
      title: "4. Generate Content Ideas & Calendar",
      done: (summary?.ideasCount ?? 0) > 0,
      href: "/social/ideas",
      desc: `${summary?.ideasCount ?? 0} content ideas saved for this brand.`,
      icon: Lightbulb,
    },
    {
      title: "5. Review, Schedule & Publish",
      done: (summary?.publishedCount ?? 0) > 0,
      href: "/social/queue",
      desc: `${summary?.pendingApprovals ?? 0} pending approvals · ${summary?.scheduledCount ?? 0} scheduled`,
      icon: CalendarDays,
    },
  ];

  return (
    <AppShell
      title="Social Media Manager"
      subtitle={
        activeBrand
          ? `Managing ${activeBrand.business_name} (${activeBrand.instagram_handle || "No IG handle"})`
          : "Multi-brand AI social media management & automation"
      }
      actions={
        <Link
          href="/social/brands"
          className="inline-flex items-center gap-1.5 rounded-md bg-[#3B82F6] px-3 py-2 text-xs font-medium text-white hover:bg-[#2563EB]"
        >
          <Building2 className="h-3.5 w-3.5" />
          <span>Manage Brands</span>
        </Link>
      }
    >
      {schemaMissing && (
        <div className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] p-4 text-sm text-[#92400E]">
          <strong>Database Migration Required:</strong> Run{" "}
          <code>supabase/migrations/003_social_media_manager.sql</code> in Supabase
          SQL Editor to activate the Social Media Manager tables.
        </div>
      )}

      {/* Honest Analytics State */}
      <section className="rounded-lg border border-[#E2E8F0] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#1E293B]">
              Account Performance Overview
            </h2>
            <p className="text-xs text-[#64748B]">
              Displays only real metrics synced from official Meta APIs. No
              simulated or fabricated numbers.
            </p>
          </div>
          {summary?.hasConnectedAccount ? (
            <StatusBadge label="Connected" variant="success" />
          ) : (
            <StatusBadge label="Not Connected" variant="warning" />
          )}
        </div>

        {loading ? (
          <p className="mt-4 text-sm text-[#64748B]">Loading status...</p>
        ) : !activeBrand ? (
          <div className="mt-4 rounded-md border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-5 text-sm text-[#475569]">
            Select or create a client brand in{" "}
            <Link href="/social/brands" className="font-medium text-[#3B82F6] underline">
              Client Brands
            </Link>{" "}
            to get started.
          </div>
        ) : !summary?.hasConnectedAccount ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <div className="flex items-start gap-2.5 text-sm text-[#475569]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
              <div>
                <p className="font-medium text-[#1E293B]">
                  No Instagram or Facebook account connected for{" "}
                  {activeBrand.business_name}
                </p>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  Connect an official Meta account in Connected Accounts to sync
                  followers, reach, views, and engagement.
                </p>
              </div>
            </div>
            <Link
              href="/social/accounts"
              className="inline-flex items-center gap-1 rounded-md bg-[#1E3A5F] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#162D4A]"
            >
              <span>Connect Account</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-4">
            <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <p className="text-xs text-[#64748B]">Followers</p>
              <p className="mt-1 text-xl font-semibold text-[#1E293B]">
                {summary.accounts[0]?.followers_count ?? "Sync required"}
              </p>
            </div>
            <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <p className="text-xs text-[#64748B]">Pending Approvals</p>
              <p className="mt-1 text-xl font-semibold text-[#1E293B]">
                {summary.pendingApprovals}
              </p>
            </div>
            <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <p className="text-xs text-[#64748B]">Scheduled</p>
              <p className="mt-1 text-xl font-semibold text-[#1E293B]">
                {summary.scheduledCount}
              </p>
            </div>
            <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <p className="text-xs text-[#64748B]">Enquiries Captured</p>
              <p className="mt-1 text-xl font-semibold text-[#1E293B]">
                {summary.enquiriesCount}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Beginner-Friendly Setup Wizard */}
      <section className="rounded-lg border border-[#E2E8F0] bg-white p-5">
        <h2 className="text-base font-semibold text-[#1E293B]">
          Setup Wizard
        </h2>
        <p className="mt-0.5 text-xs text-[#64748B]">
          Follow these steps in order to launch social automation for{" "}
          {activeBrand ? activeBrand.business_name : "your client brand"}.
        </p>

        <div className="mt-4 space-y-2.5">
          {wizardSteps.map((step) => {
            const Icon = step.icon;
            return (
              <Link
                key={step.title}
                href={step.href}
                className="flex items-center justify-between gap-3 rounded-md border border-[#E2E8F0] p-3.5 transition-colors hover:bg-[#F8FAFC]"
              >
                <div className="flex items-start gap-3">
                  {step.done ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" />
                  ) : (
                    <Circle className="mt-0.5 h-4 w-4 shrink-0 text-[#94A3B8]" />
                  )}
                  <div>
                    <p className="flex items-center gap-1.5 text-sm font-medium text-[#1E293B]">
                      <Icon className="h-3.5 w-3.5 text-[#3B82F6]" />
                      <span>{step.title}</span>
                    </p>
                    <p className="text-xs text-[#64748B]">{step.desc}</p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-[#64748B]" />
              </Link>
            );
          })}
        </div>
      </section>

      {/* Real Environment & Integration Status */}
      {envStatus && (
        <section className="rounded-lg border border-[#E2E8F0] bg-white p-5">
          <h2 className="text-base font-semibold text-[#1E293B]">
            Module Integration Status
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                label: "Gemini AI (Brand Brain & Captions)",
                ok: envStatus.geminiConfigured,
              },
              {
                label: "Meta Graph API (IG & FB OAuth)",
                ok: envStatus.metaConfigured,
              },
              {
                label: "Supabase Database & Storage",
                ok: envStatus.storageConfigured,
              },
              {
                label: "Token Encryption Key",
                ok: envStatus.encryptionConfigured,
              },
              {
                label: "Video Rendering Worker (FFmpeg)",
                ok: envStatus.videoWorkerConfigured,
              },
              {
                label: "External Video AI Provider",
                ok: envStatus.externalVideoApiConfigured,
              },
            ].map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-xs"
              >
                <span className="font-medium text-[#1E293B]">{item.label}</span>
                <StatusBadge
                  label={item.ok ? "Configured" : "Setup Needed"}
                  variant={item.ok ? "success" : "warning"}
                />
              </div>
            ))}
          </div>
        </section>
      )}
    </AppShell>
  );
}

