"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { useBrand } from "@/components/BrandContext";
import { StatusBadge } from "@/components/StatusBadge";
import type { CalendarItemStatus, ContentCalendarItem } from "@/types/social";
import { CalendarDays, List, Sparkles, Trash2 } from "lucide-react";

const STATUS_OPTIONS: CalendarItemStatus[] = [
  "idea",
  "draft",
  "generating",
  "ready_for_review",
  "approved",
  "scheduled",
  "publishing",
  "published",
  "failed",
];

export default function ContentCalendarPage() {
  const { activeBrand } = useBrand();
  const [items, setItems] = useState<ContentCalendarItem[]>([]);
  const [view, setView] = useState<"calendar" | "list">("calendar");
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);

  // Generator config
  const [days, setDays] = useState<7 | 15 | 30>(15);
  const [postsCount, setPostsCount] = useState(4);
  const [reelsCount, setReelsCount] = useState(3);
  const [carouselsCount, setCarouselsCount] = useState(2);
  const [publishingTime, setPublishingTime] = useState("10:00");
  const [language, setLanguage] = useState("en");

  const loadCalendar = useCallback(async () => {
    if (!activeBrand) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(
        `/api/social/calendar?brandId=${encodeURIComponent(activeBrand.id)}`
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load calendar");
      setItems(json.items ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load calendar");
    } finally {
      setLoading(false);
    }
  }, [activeBrand]);

  useEffect(() => {
    loadCalendar();
  }, [loadCalendar]);

  async function handleGenerateCalendar(e: React.FormEvent) {
    e.preventDefault();
    if (!activeBrand) return;
    setGenerating(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/social/calendar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandId: activeBrand.id,
          days,
          postsCount,
          reelsCount,
          carouselsCount,
          publishingTime,
          language,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Calendar generation failed");
      await loadCalendar();
      setNotice(`Generated ${json.items?.length ?? 0} balanced calendar items.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Calendar generation failed");
    } finally {
      setGenerating(false);
    }
  }

  async function updateItem(id: string, updates: Partial<ContentCalendarItem>) {
    try {
      const res = await fetch("/api/social/calendar", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...updates }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Update failed");
      setItems((prev) => prev.map((i) => (i.id === id ? json.item : i)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    }
  }

  async function deleteItem(id: string) {
    try {
      await fetch(`/api/social/calendar?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      setItems((prev) => prev.filter((i) => i.id !== id));
    } catch {
      // ignore
    }
  }

  // Group items by scheduled_date for Calendar view
  const groupedDates = Array.from(
    items.reduce((map, item) => {
      const arr = map.get(item.scheduled_date) ?? [];
      arr.push(item);
      map.set(item.scheduled_date, arr);
      return map;
    }, new Map<string, ContentCalendarItem[]>())
  ).sort(([a], [b]) => a.localeCompare(b));

  return (
    <AppShell
      title="Content Calendar"
      subtitle={
        activeBrand
          ? `7 / 15 / 30-day content schedule for ${activeBrand.business_name} (Asia/Kolkata)`
          : "Select a brand to plan content"
      }
      actions={
        <div className="flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-white p-1">
          <button
            type="button"
            onClick={() => setView("calendar")}
            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium ${
              view === "calendar" ? "bg-[#1E3A5F] text-white" : "text-[#64748B]"
            }`}
          >
            <CalendarDays className="h-3.5 w-3.5" />
            <span>Calendar</span>
          </button>
          <button
            type="button"
            onClick={() => setView("list")}
            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium ${
              view === "list" ? "bg-[#1E3A5F] text-white" : "text-[#64748B]"
            }`}
          >
            <List className="h-3.5 w-3.5" />
            <span>List</span>
          </button>
        </div>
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
      ) : (
        <>
          <form
            onSubmit={handleGenerateCalendar}
            className="grid gap-3 rounded-lg border border-[#E2E8F0] bg-white p-5 sm:grid-cols-3 lg:grid-cols-6"
          >
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Horizon
              </label>
              <select
                value={days}
                onChange={(e) => setDays(Number(e.target.value) as 7 | 15 | 30)}
                className="w-full rounded-md border border-[#E2E8F0] px-2.5 py-2 text-xs"
              >
                <option value={7}>7 Days</option>
                <option value={15}>15 Days</option>
                <option value={30}>30 Days</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Posts
              </label>
              <input
                type="number"
                min={0}
                max={20}
                value={postsCount}
                onChange={(e) => setPostsCount(Number(e.target.value))}
                className="w-full rounded-md border border-[#E2E8F0] px-2.5 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Reels
              </label>
              <input
                type="number"
                min={0}
                max={20}
                value={reelsCount}
                onChange={(e) => setReelsCount(Number(e.target.value))}
                className="w-full rounded-md border border-[#E2E8F0] px-2.5 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Carousels
              </label>
              <input
                type="number"
                min={0}
                max={20}
                value={carouselsCount}
                onChange={(e) => setCarouselsCount(Number(e.target.value))}
                className="w-full rounded-md border border-[#E2E8F0] px-2.5 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Time &amp; Lang
              </label>
              <div className="flex gap-1">
                <input
                  type="time"
                  value={publishingTime}
                  onChange={(e) => setPublishingTime(e.target.value)}
                  className="w-full rounded-md border border-[#E2E8F0] px-2 py-2 text-xs"
                />
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="rounded-md border border-[#E2E8F0] px-1.5 py-2 text-xs"
                >
                  <option value="en">EN</option>
                  <option value="hi">HI</option>
                  <option value="hinglish">HG</option>
                  <option value="gu">GU</option>
                </select>
              </div>
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={generating}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-[#3B82F6] px-3 py-2 text-xs font-medium text-white hover:bg-[#2563EB] disabled:opacity-60"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{generating ? "Planning..." : "Generate Calendar"}</span>
              </button>
            </div>
          </form>

          {loading ? (
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 text-sm text-[#64748B]">
              Loading calendar...
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 text-sm text-[#64748B]">
              No scheduled items yet. Generate a 7, 15, or 30-day calendar above.
            </div>
          ) : view === "calendar" ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {groupedDates.map(([dateStr, dayItems]) => (
                <div
                  key={dateStr}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (draggedId) {
                      updateItem(draggedId, { scheduled_date: dateStr });
                      setDraggedId(null);
                    }
                  }}
                  className="rounded-lg border border-[#E2E8F0] bg-white p-4"
                >
                  <div className="mb-3 flex items-center justify-between border-b border-[#E2E8F0] pb-2">
                    <span className="text-xs font-semibold text-[#1E3A5F]">
                      {new Date(`${dateStr}T00:00:00`).toDateString()}
                    </span>
                    <span className="text-[11px] text-[#64748B]">
                      Drag cards here to reschedule
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {dayItems.map((item) => (
                      <div
                        key={item.id}
                        draggable
                        onDragStart={() => setDraggedId(item.id)}
                        className="cursor-grab rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold text-[#1E293B]">
                            {item.title}
                          </span>
                          <button
                            type="button"
                            onClick={() => deleteItem(item.id)}
                            className="text-[#94A3B8] hover:text-[#DC2626]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <p className="mt-1 text-[11px] text-[#64748B]">
                          {item.format.toUpperCase()} · {item.platform} ·{" "}
                          {item.scheduled_time}
                        </p>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <select
                            value={item.status}
                            onChange={(e) =>
                              updateItem(item.id, {
                                status: e.target.value as CalendarItemStatus,
                              })
                            }
                            className="rounded border border-[#E2E8F0] bg-white px-2 py-1 text-[11px]"
                          >
                            {STATUS_OPTIONS.map((s) => (
                              <option key={s} value={s}>
                                {s.replace(/_/g, " ")}
                              </option>
                            ))}
                          </select>
                          <StatusBadge label={item.status} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <section className="rounded-lg border border-[#E2E8F0] bg-white overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                    <th className="px-4 py-2.5 font-medium">Date</th>
                    <th className="px-4 py-2.5 font-medium">Title</th>
                    <th className="px-4 py-2.5 font-medium">Format</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-4 py-2.5">
                        <input
                          type="date"
                          value={item.scheduled_date}
                          onChange={(e) =>
                            updateItem(item.id, { scheduled_date: e.target.value })
                          }
                          className="rounded border border-[#E2E8F0] px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="px-4 py-2.5 font-medium text-[#1E293B]">
                        {item.title}
                      </td>
                      <td className="px-4 py-2.5 uppercase">{item.format}</td>
                      <td className="px-4 py-2.5">
                        <select
                          value={item.status}
                          onChange={(e) =>
                            updateItem(item.id, {
                              status: e.target.value as CalendarItemStatus,
                            })
                          }
                          className="rounded border border-[#E2E8F0] px-2 py-1 text-xs"
                        >
                          {STATUS_OPTIONS.map((s) => (
                            <option key={s} value={s}>
                              {s.replace(/_/g, " ")}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() => deleteItem(item.id)}
                          className="text-[#DC2626] hover:underline"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </>
      )}
    </AppShell>
  );
}
