"use client";

import { Badge } from "@tutly/ui/badge";

type StatusVariant = "warning" | "success" | "danger" | "muted";

const statusMap: Record<string, { variant: StatusVariant; label: string }> = {
  PENDING: { variant: "warning", label: "Pending" },
  ACTIVE: { variant: "success", label: "Active" },
  SUSPENDED: { variant: "danger", label: "Suspended" },
  ARCHIVED: { variant: "muted", label: "Archived" },
  PENDING_VERIFICATION: { variant: "warning", label: "Pending verification" },
  FAILED: { variant: "danger", label: "Failed" },
  REMOVED: { variant: "muted", label: "Removed" },
};

export function StatusBadge({ status }: { status: string }) {
  const s = statusMap[status] ?? statusMap.PENDING!;

  return <Badge variant={s.variant}>{s.label}</Badge>;
}
