import React from "react";

type BadgeVariant = "neutral" | "info" | "success" | "warning" | "error";

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  neutral: "bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]",
  info: "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]",
  success: "bg-[#F0FDF4] text-[#16A34A] border-[#BBF7D0]",
  warning: "bg-[#FFFBEB] text-[#D97706] border-[#FDE68A]",
  error: "bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]",
};

export function getStatusVariant(status: string): BadgeVariant {
  const s = status.toLowerCase();
  if (
    [
      "verified",
      "active",
      "completed",
      "sent",
      "approved",
      "converted",
      "interested",
      "confirmed",
      "connected",
    ].includes(s)
  ) {
    return "success";
  }
  if (
    [
      "partial",
      "pending",
      "draft",
      "draft_ready",
      "running",
      "paused",
      "proposed",
      "price concern",
      "follow-up later",
      "need more information",
      "incomplete",
      "opportunity_report",
    ].includes(s)
  ) {
    return "warning";
  }
  if (
    [
      "failed",
      "error",
      "blocked",
      "rejected",
      "not_interested",
      "not interested",
      "do_not_contact",
      "cancelled",
      "unreachable",
      "inactive",
      "declined",
    ].includes(s)
  ) {
    return "error";
  }
  if (
    [
      "audited",
      "contacted",
      "replied",
      "meeting_booked",
      "meeting request",
      "proposal_sent",
    ].includes(s)
  ) {
    return "info";
  }
  return "neutral";
}

export function StatusBadge({
  label,
  variant,
}: {
  label: string;
  variant?: BadgeVariant;
}) {
  const resolved = variant ?? getStatusVariant(label);
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium capitalize ${VARIANT_CLASSES[resolved]}`}
    >
      {label.replace(/_/g, " ")}
    </span>
  );
}

