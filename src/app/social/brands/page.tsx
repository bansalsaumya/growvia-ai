"use client";

import React, { useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useBrand } from "@/components/BrandContext";
import { StatusBadge } from "@/components/StatusBadge";
import type { Brand } from "@/types/social";
import { Plus, Sparkles, Edit2, Trash2, CheckCircle2, Globe } from "lucide-react";

interface BrandFormState {
  business_name: string;
  website_url: string;
  industry: string;
  description: string;
  products_services_text: string;
  target_audience_text: string;
  location: string;
  contact_number: string;
  email_address: string;
  instagram_handle: string;
  facebook_page_name: string;
  logo_url: string;
  primary_color: string;
  secondary_color: string;
  preferred_fonts: string;
  tone_of_voice: string;
  content_language: string;
  marketing_objectives: string;
  competitors_text: string;
  content_preferences: string;
  restricted_topics: string;
  product_specifications: string;
}

const EMPTY_FORM: BrandFormState = {
  business_name: "",
  website_url: "",
  industry: "",
  description: "",
  products_services_text: "",
  target_audience_text: "",
  location: "",
  contact_number: "",
  email_address: "",
  instagram_handle: "",
  facebook_page_name: "",
  logo_url: "",
  primary_color: "#1E3A5F",
  secondary_color: "#3B82F6",
  preferred_fonts: "Inter, sans-serif",
  tone_of_voice: "Professional, educational, trustworthy",
  content_language: "en",
  marketing_objectives: "",
  competitors_text: "",
  content_preferences: "",
  restricted_topics: "",
  product_specifications: "",
};

function splitList(val: string): string[] {
  return val
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export default function ClientBrandsPage() {
  const { brands, activeBrandId, setActiveBrandId, refreshBrands, loading, schemaMissing } =
    useBrand();

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<BrandFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function openNewForm() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
    setError(null);
  }

  function openEditForm(b: Brand) {
    setEditingId(b.id);
    setForm({
      business_name: b.business_name,
      website_url: b.website_url || "",
      industry: b.industry || "",
      description: b.description || "",
      products_services_text: (b.products_services || []).join("\n"),
      target_audience_text: (b.target_audience || []).join("\n"),
      location: b.location || "",
      contact_number: b.contact_number || "",
      email_address: b.email_address || "",
      instagram_handle: b.instagram_handle || "",
      facebook_page_name: b.facebook_page_name || "",
      logo_url: b.logo_url || "",
      primary_color: b.primary_color || "#1E3A5F",
      secondary_color: b.secondary_color || "#3B82F6",
      preferred_fonts: b.preferred_fonts || "Inter, sans-serif",
      tone_of_voice: b.tone_of_voice || "",
      content_language: b.content_language || "en",
      marketing_objectives: b.marketing_objectives || "",
      competitors_text: (b.competitors || []).join(", "),
      content_preferences: b.content_preferences || "",
      restricted_topics: b.restricted_topics || "",
      product_specifications: b.product_specifications || "",
    });
    setShowForm(true);
    setError(null);
  }

  async function handleSeedAarohi() {
    setSeeding(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/social/brands", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ starter: "aarohi" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to create starter brand");
      await refreshBrands();
      if (json.brand?.id) setActiveBrandId(json.brand.id);
      setNotice(
        json.alreadyExists
          ? "Aarohi Enterprise starter brand already exists and is now active."
          : "Created Aarohi Enterprise starter brand profile."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create starter brand");
    } finally {
      setSeeding(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);

    const payload = {
      business_name: form.business_name.trim(),
      website_url: form.website_url.trim() || null,
      industry: form.industry.trim(),
      description: form.description.trim(),
      products_services: splitList(form.products_services_text),
      target_audience: splitList(form.target_audience_text),
      location: form.location.trim(),
      contact_number: form.contact_number.trim() || null,
      email_address: form.email_address.trim() || null,
      instagram_handle: form.instagram_handle.trim() || null,
      facebook_page_name: form.facebook_page_name.trim() || null,
      logo_url: form.logo_url.trim() || null,
      primary_color: form.primary_color,
      secondary_color: form.secondary_color,
      preferred_fonts: form.preferred_fonts.trim(),
      tone_of_voice: form.tone_of_voice.trim(),
      content_language: form.content_language,
      marketing_objectives: form.marketing_objectives.trim(),
      competitors: splitList(form.competitors_text),
      content_preferences: form.content_preferences.trim(),
      restricted_topics: form.restricted_topics.trim(),
      product_specifications: form.product_specifications.trim(),
    };

    try {
      const url = editingId
        ? `/api/social/brands/${editingId}`
        : "/api/social/brands";
      const res = await fetch(url, {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save brand");

      await refreshBrands();
      if (json.brand?.id) setActiveBrandId(json.brand.id);
      setShowForm(false);
      setNotice(editingId ? "Brand updated successfully." : "Brand created successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save brand");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(brand: Brand) {
    if (!window.confirm(`Delete client brand "${brand.business_name}"?`)) return;
    setError(null);
    try {
      const res = await fetch(`/api/social/brands/${brand.id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to delete brand");
      await refreshBrands();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete brand");
    }
  }

  return (
    <AppShell
      title="Client Brands"
      subtitle="Manage isolated brand profiles, products, visual identity, and content rules"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={seeding}
            onClick={handleSeedAarohi}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-2 text-xs font-medium text-[#1D4ED8] hover:bg-[#DBEAFE] disabled:opacity-60"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>
              {seeding ? "Adding..." : "Add Starter: Aarohi Enterprise"}
            </span>
          </button>
          <button
            type="button"
            onClick={openNewForm}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#3B82F6] px-3 py-2 text-xs font-medium text-white hover:bg-[#2563EB]"
          >
            <Plus className="h-4 w-4" />
            <span>New Client Brand</span>
          </button>
        </div>
      }
    >
      {schemaMissing && (
        <div className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] p-4 text-sm text-[#92400E]">
          <strong>Database Migration Required:</strong> Please run{" "}
          <code>supabase/migrations/003_social_media_manager.sql</code> in your
          Supabase SQL Editor to create the Social Media Manager tables.
        </div>
      )}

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

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-lg border border-[#E2E8F0] bg-white p-6"
        >
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <h2 className="text-base font-semibold text-[#1E293B]">
              {editingId ? "Edit Client Brand" : "Create Client Brand"}
            </h2>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-xs text-[#64748B] hover:underline"
            >
              Cancel
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Business Name *
              </label>
              <input
                type="text"
                required
                value={form.business_name}
                onChange={(e) => setForm({ ...form, business_name: e.target.value })}
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Website URL
              </label>
              <input
                type="url"
                placeholder="https://..."
                value={form.website_url}
                onChange={(e) => setForm({ ...form, website_url: e.target.value })}
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Industry
              </label>
              <input
                type="text"
                value={form.industry}
                onChange={(e) => setForm({ ...form, industry: e.target.value })}
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Business Location
              </label>
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Contact Number
              </label>
              <input
                type="text"
                value={form.contact_number}
                onChange={(e) => setForm({ ...form, contact_number: e.target.value })}
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Email Address
              </label>
              <input
                type="email"
                value={form.email_address}
                onChange={(e) => setForm({ ...form, email_address: e.target.value })}
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Instagram Handle
              </label>
              <input
                type="text"
                placeholder="@handle"
                value={form.instagram_handle}
                onChange={(e) =>
                  setForm({ ...form, instagram_handle: e.target.value })
                }
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Facebook Page Name
              </label>
              <input
                type="text"
                value={form.facebook_page_name}
                onChange={(e) =>
                  setForm({ ...form, facebook_page_name: e.target.value })
                }
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Brand Logo URL
              </label>
              <input
                type="url"
                placeholder="https://..."
                value={form.logo_url}
                onChange={(e) => setForm({ ...form, logo_url: e.target.value })}
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Primary Color
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={form.primary_color}
                  onChange={(e) =>
                    setForm({ ...form, primary_color: e.target.value })
                  }
                  className="h-9 w-12 rounded border border-[#E2E8F0]"
                />
                <input
                  type="text"
                  value={form.primary_color}
                  onChange={(e) =>
                    setForm({ ...form, primary_color: e.target.value })
                  }
                  className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Secondary Color
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={form.secondary_color}
                  onChange={(e) =>
                    setForm({ ...form, secondary_color: e.target.value })
                  }
                  className="h-9 w-12 rounded border border-[#E2E8F0]"
                />
                <input
                  type="text"
                  value={form.secondary_color}
                  onChange={(e) =>
                    setForm({ ...form, secondary_color: e.target.value })
                  }
                  className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Preferred Fonts
              </label>
              <input
                type="text"
                value={form.preferred_fonts}
                onChange={(e) =>
                  setForm({ ...form, preferred_fonts: e.target.value })
                }
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Content Language
              </label>
              <select
                value={form.content_language}
                onChange={(e) =>
                  setForm({ ...form, content_language: e.target.value })
                }
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              >
                <option value="en">English</option>
                <option value="hi">Hindi</option>
                <option value="hinglish">Hinglish</option>
                <option value="gu">Gujarati</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Brand Tone of Voice
              </label>
              <input
                type="text"
                value={form.tone_of_voice}
                onChange={(e) =>
                  setForm({ ...form, tone_of_voice: e.target.value })
                }
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Business Description
              </label>
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Marketing Objectives
              </label>
              <textarea
                rows={3}
                value={form.marketing_objectives}
                onChange={(e) =>
                  setForm({ ...form, marketing_objectives: e.target.value })
                }
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Products &amp; Services (one per line or comma-separated)
              </label>
              <textarea
                rows={4}
                value={form.products_services_text}
                onChange={(e) =>
                  setForm({ ...form, products_services_text: e.target.value })
                }
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Target Audience (one per line or comma-separated)
              </label>
              <textarea
                rows={4}
                value={form.target_audience_text}
                onChange={(e) =>
                  setForm({ ...form, target_audience_text: e.target.value })
                }
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Content Preferences (Visual &amp; Layout Style)
              </label>
              <textarea
                rows={2}
                value={form.content_preferences}
                onChange={(e) =>
                  setForm({ ...form, content_preferences: e.target.value })
                }
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Restricted Topics / Guardrails
              </label>
              <textarea
                rows={2}
                value={form.restricted_topics}
                onChange={(e) =>
                  setForm({ ...form, restricted_topics: e.target.value })
                }
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Product Specifications
              </label>
              <textarea
                rows={2}
                value={form.product_specifications}
                onChange={(e) =>
                  setForm({ ...form, product_specifications: e.target.value })
                }
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Competitors (comma-separated)
              </label>
              <textarea
                rows={2}
                value={form.competitors_text}
                onChange={(e) =>
                  setForm({ ...form, competitors_text: e.target.value })
                }
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-md border border-[#E2E8F0] px-4 py-2 text-sm text-[#64748B]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-[#3B82F6] px-5 py-2 text-sm font-medium text-white hover:bg-[#2563EB] disabled:opacity-60"
            >
              {saving ? "Saving..." : editingId ? "Update Brand" : "Create Brand"}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 text-sm text-[#64748B]">
          Loading client brands...
        </div>
      ) : brands.length === 0 ? (
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-8 text-center">
          <p className="text-base font-semibold text-[#1E293B]">
            No client brands created yet
          </p>
          <p className="mt-1 text-sm text-[#64748B]">
            Create a brand profile or add the editable{" "}
            <strong>Aarohi Enterprise</strong> starter brand to begin.
          </p>
          <div className="mt-4 flex justify-center gap-3">
            <button
              type="button"
              onClick={handleSeedAarohi}
              disabled={seeding}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#1E3A5F] px-4 py-2 text-sm font-medium text-white hover:bg-[#162D4A]"
            >
              <Sparkles className="h-4 w-4" />
              <span>Add Aarohi Enterprise</span>
            </button>
            <button
              type="button"
              onClick={openNewForm}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-medium text-[#1E293B] hover:bg-[#F8FAFC]"
            >
              <Plus className="h-4 w-4" />
              <span>Create Custom Brand</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {brands.map((brand) => {
            const isActive = brand.id === activeBrandId;
            return (
              <div
                key={brand.id}
                className={`rounded-lg border bg-white p-5 transition-colors ${
                  isActive ? "border-[#3B82F6] ring-1 ring-[#3B82F6]" : "border-[#E2E8F0]"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-sm font-bold text-white"
                      style={{ backgroundColor: brand.primary_color || "#1E3A5F" }}
                    >
                      {brand.business_name.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-semibold text-[#1E293B]">
                          {brand.business_name}
                        </h3>
                        {isActive && <StatusBadge label="Active" variant="success" />}
                      </div>
                      <p className="text-xs text-[#64748B]">
                        {brand.industry || "No industry set"} ·{" "}
                        {brand.location || "No location"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditForm(brand)}
                      className="rounded p-1.5 text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#1E293B]"
                      title="Edit brand"
                    >
                      <Edit2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(brand)}
                      className="rounded p-1.5 text-[#64748B] hover:bg-[#FEF2F2] hover:text-[#DC2626]"
                      title="Delete brand"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <p className="mt-3 line-clamp-2 text-xs text-[#475569]">
                  {brand.description || "No description provided."}
                </p>

                <div className="mt-3 flex flex-wrap gap-2 text-xs text-[#64748B]">
                  {brand.instagram_handle && (
                    <span className="rounded bg-[#F8FAFC] px-2 py-0.5 border border-[#E2E8F0]">
                      IG: {brand.instagram_handle}
                    </span>
                  )}
                  <span className="rounded bg-[#F8FAFC] px-2 py-0.5 border border-[#E2E8F0]">
                    {brand.products_services?.length ?? 0} Products
                  </span>
                  <span className="rounded bg-[#F8FAFC] px-2 py-0.5 border border-[#E2E8F0]">
                    {brand.target_audience?.length ?? 0} Audiences
                  </span>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[#E2E8F0] pt-3">
                  {brand.website_url ? (
                    <a
                      href={brand.website_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-[#3B82F6] hover:underline"
                    >
                      <Globe className="h-3.5 w-3.5" />
                      <span>Website</span>
                    </a>
                  ) : (
                    <span className="text-xs text-[#94A3B8]">No website</span>
                  )}

                  {!isActive ? (
                    <button
                      type="button"
                      onClick={() => setActiveBrandId(brand.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] px-3 py-1 text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#3B82F6]" />
                      <span>Switch to Brand</span>
                    </button>
                  ) : (
                    <span className="text-xs font-medium text-[#16A34A]">
                      Currently Selected
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}

