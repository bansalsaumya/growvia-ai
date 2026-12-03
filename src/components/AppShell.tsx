"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Search,
  Globe,
  PenTool,
  Handshake,
  Users,
  Mail,
  Bot,
  BarChart3,
  Settings,
  LogOut,
  Menu,
  X,
  ChevronDown,
  ChevronRight,
  Share2,
  Building2,
  Link2,
  Brain,
  TrendingUp,
  Lightbulb,
  CalendarDays,
  Image as ImageIcon,
  Film,
  FolderOpen,
  Clock,
  MessageSquare,
  FileBarChart,
  Sliders,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useBrand } from "@/components/BrandContext";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/lead-hunter", label: "AI Lead Hunter", icon: Search },
  { href: "/website-auditor", label: "Website Auditor", icon: Globe },
  { href: "/ai-writer", label: "AI Writer", icon: PenTool },
  { href: "/ai-closer", label: "AI Closer", icon: Handshake },
  { href: "/leads", label: "Leads & CRM", icon: Users },
  { href: "/email-center", label: "Email Center", icon: Mail },
  { href: "/automation", label: "Automation Center", icon: Bot },
  { href: "/reports", label: "Reports", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings },
];

const SOCIAL_NAV_ITEMS = [
  { href: "/social", label: "Social Dashboard", icon: Share2 },
  { href: "/social/brands", label: "Client Brands", icon: Building2 },
  { href: "/social/accounts", label: "Connected Accounts", icon: Link2 },
  { href: "/social/brand-brain", label: "AI Brand Brain", icon: Brain },
  { href: "/social/analytics", label: "Account Analytics", icon: TrendingUp },
  { href: "/social/ideas", label: "Idea Studio", icon: Lightbulb },
  { href: "/social/calendar", label: "Content Calendar", icon: CalendarDays },
  { href: "/social/post-creator", label: "Post Creator", icon: ImageIcon },
  { href: "/social/reel-creator", label: "Reel Creator", icon: Film },
  { href: "/social/media", label: "Media Library", icon: FolderOpen },
  { href: "/social/queue", label: "Publishing Queue", icon: Clock },
  { href: "/social/comments", label: "Comments & Enquiries", icon: MessageSquare },
  { href: "/social/reports", label: "Social Reports", icon: FileBarChart },
  { href: "/social/automation", label: "Automation Settings", icon: Sliders },
];

export function AppShell({
  children,
  title,
  subtitle,
  actions,
}: {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const isSocialRoute = pathname.startsWith("/social");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [socialOpen, setSocialOpen] = useState(isSocialRoute);
  const { brands, activeBrand, setActiveBrandId } = useBrand();

  async function handleLogout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#1E3A5F] text-white">
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <div>
          <span className="text-lg font-semibold tracking-tight text-white">
            Growvia AI
          </span>
          <p className="text-xs text-white/70">Saumya Bansal</p>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded p-1 text-white/80 hover:bg-white/10 lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                active
                  ? "bg-[#3B82F6] text-white"
                  : "text-white/80 hover:bg-white/10 hover:text-white"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}

        {/* Expandable Social Media Manager Section */}
        <div className="mt-3 border-t border-white/10 pt-3">
          <button
            type="button"
            onClick={() => setSocialOpen((prev) => !prev)}
            className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-sm font-medium transition-colors ${
              isSocialRoute
                ? "bg-white/15 text-white"
                : "text-white/85 hover:bg-white/10 hover:text-white"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Share2 className="h-4 w-4 shrink-0" />
              <span>Social Media Manager</span>
            </span>
            {socialOpen ? (
              <ChevronDown className="h-4 w-4 shrink-0" />
            ) : (
              <ChevronRight className="h-4 w-4 shrink-0" />
            )}
          </button>

          {socialOpen && (
            <div className="mt-1 space-y-0.5 pl-2">
              {SOCIAL_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/social"
                    ? pathname === "/social"
                    : pathname.startsWith(item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-2.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? "bg-[#3B82F6] text-white"
                        : "text-white/75 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </nav>

      <div className="border-t border-white/10 p-3">
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-white/80 transition-colors hover:bg-white/10 hover:text-white"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F8FAFC]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-60 shrink-0 lg:block">{sidebarContent}</aside>

      {/* Mobile Sidebar Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="border-b border-[#E2E8F0] bg-white px-4 py-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="rounded-md border border-[#E2E8F0] p-2 text-[#1E293B] hover:bg-[#F8FAFC] lg:hidden"
                aria-label="Open navigation"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <h1 className="text-xl font-semibold text-[#1E293B]">
                  {title}
                </h1>
                {subtitle && (
                  <p className="text-sm text-[#64748B]">{subtitle}</p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {(isSocialRoute || brands.length > 0) && (
                <div className="flex items-center gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5">
                  <Building2 className="h-3.5 w-3.5 text-[#64748B]" />
                  {brands.length > 0 ? (
                    <select
                      aria-label="Active Client Brand"
                      value={activeBrand?.id ?? ""}
                      onChange={(e) => setActiveBrandId(e.target.value)}
                      className="bg-transparent text-xs font-medium text-[#1E293B] focus:outline-none"
                    >
                      {brands.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.business_name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <Link
                      href="/social/brands"
                      className="text-xs font-medium text-[#3B82F6] hover:underline"
                    >
                      + Add Brand
                    </Link>
                  )}
                </div>
              )}
              {actions && <div className="flex items-center gap-2">{actions}</div>}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">
          <div className="mx-auto max-w-7xl space-y-6">{children}</div>
        </main>
      </div>
    </div>
  );
}

