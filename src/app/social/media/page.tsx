"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { useBrand } from "@/components/BrandContext";
import type { MediaAsset } from "@/types/social";
import { Upload, Trash2, Download, Search } from "lucide-react";

const ASSET_TYPES = [
  { value: "product_photo", label: "Product Photo" },
  { value: "factory_video", label: "Factory Video" },
  { value: "brand_logo", label: "Brand Logo" },
  { value: "background_image", label: "Background Image" },
  { value: "voiceover", label: "Voiceover Audio" },
  { value: "generated_image", label: "Generated Image" },
  { value: "generated_reel", label: "Generated Reel" },
  { value: "reference", label: "Reference Content" },
];

export default function MediaLibraryPage() {
  const { activeBrand } = useBrand();
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState("All");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [assetType, setAssetType] = useState("product_photo");
  const [folder, setFolder] = useState("Products");
  const [tags, setTags] = useState("");
  const [notes, setNotes] = useState("");

  const loadAssets = useCallback(async () => {
    if (!activeBrand) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const qs = new URLSearchParams({ brandId: activeBrand.id });
      if (filterType !== "All") qs.set("assetType", filterType);
      if (search.trim()) qs.set("search", search.trim());

      const res = await fetch(`/api/social/media?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load media");
      setAssets(json.assets ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load media");
    } finally {
      setLoading(false);
    }
  }, [activeBrand, filterType, search]);

  useEffect(() => {
    loadAssets();
  }, [loadAssets]);

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!activeBrand || !file) return;
    setUploading(true);
    setError(null);
    setNotice(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("brandId", activeBrand.id);
      fd.append("assetType", assetType);
      fd.append("folder", folder);
      fd.append("tags", tags);
      fd.append("notes", notes);

      const res = await fetch("/api/social/media", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Upload failed");
      setAssets((prev) => [json.asset, ...prev]);
      setFile(null);
      setTags("");
      setNotes("");
      setNotice(`Uploaded ${json.asset.file_name} to ${activeBrand.business_name} library.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm("Delete this media asset?")) return;
    try {
      await fetch(`/api/social/media?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      setAssets((prev) => prev.filter((a) => a.id !== id));
    } catch {
      // ignore
    }
  }

  return (
    <AppShell
      title="Media Library"
      subtitle={
        activeBrand
          ? `Brand-isolated assets for ${activeBrand.business_name}`
          : "Select a brand to manage media"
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
            onSubmit={handleUpload}
            className="space-y-4 rounded-lg border border-[#E2E8F0] bg-white p-5"
          >
            <h2 className="text-sm font-semibold text-[#1E293B]">
              Upload Brand Media (Max 25 MB)
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                  File *
                </label>
                <input
                  type="file"
                  required
                  accept="image/*,video/*,audio/*"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  className="w-full rounded border border-[#E2E8F0] px-2 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                  Asset Type
                </label>
                <select
                  value={assetType}
                  onChange={(e) => setAssetType(e.target.value)}
                  className="w-full rounded border border-[#E2E8F0] px-2.5 py-2 text-xs"
                >
                  {ASSET_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                  Folder
                </label>
                <input
                  type="text"
                  value={folder}
                  onChange={(e) => setFolder(e.target.value)}
                  className="w-full rounded border border-[#E2E8F0] px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                  Tags (comma-separated)
                </label>
                <input
                  type="text"
                  placeholder="foam, school bag, factory"
                  value={tags}
                  onChange={(e) => setTags(e.target.value)}
                  className="w-full rounded border border-[#E2E8F0] px-2.5 py-2 text-xs"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <input
                type="text"
                placeholder="Product specs / usage notes..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="flex-1 rounded border border-[#E2E8F0] px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={uploading || !file}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#3B82F6] px-4 py-2 text-xs font-medium text-white hover:bg-[#2563EB] disabled:opacity-60"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{uploading ? "Uploading..." : "Upload Asset"}</span>
              </button>
            </div>
          </form>

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[#E2E8F0] bg-white p-4">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#94A3B8]" />
              <input
                type="text"
                placeholder="Search file name or notes..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded border border-[#E2E8F0] py-1.5 pl-8 pr-3 text-xs"
              />
            </div>
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="rounded border border-[#E2E8F0] px-3 py-1.5 text-xs"
            >
              <option value="All">All Asset Types</option>
              {ASSET_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          {loading ? (
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 text-sm text-[#64748B]">
              Loading media assets...
            </div>
          ) : assets.length === 0 ? (
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 text-sm text-[#64748B]">
              No media assets uploaded for {activeBrand.business_name} yet.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {assets.map((asset) => (
                <div
                  key={asset.id}
                  className="overflow-hidden rounded-lg border border-[#E2E8F0] bg-white"
                >
                  <div className="flex h-40 items-center justify-center bg-[#F8FAFC]">
                    {asset.mime_type.startsWith("image/") ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={asset.file_url}
                        alt={asset.file_name}
                        className="h-full w-full object-cover"
                      />
                    ) : asset.mime_type.startsWith("video/") ? (
                      <video
                        src={asset.file_url}
                        controls
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <audio src={asset.file_url} controls className="w-11/12" />
                    )}
                  </div>
                  <div className="p-3 text-xs">
                    <p className="truncate font-semibold text-[#1E293B]">
                      {asset.file_name}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#64748B]">
                      {asset.folder} · {asset.asset_type.replace(/_/g, " ")}
                    </p>
                    {asset.notes && (
                      <p className="mt-1 line-clamp-2 text-[11px] text-[#475569]">
                        {asset.notes}
                      </p>
                    )}
                    <div className="mt-2.5 flex items-center justify-between border-t border-[#E2E8F0] pt-2">
                      <a
                        href={asset.file_url}
                        download={asset.file_name}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[#3B82F6] hover:underline"
                      >
                        <Download className="h-3 w-3" />
                        <span>Download</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => handleDelete(asset.id)}
                        className="text-[#DC2626] hover:underline"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </AppShell>
  );
}
