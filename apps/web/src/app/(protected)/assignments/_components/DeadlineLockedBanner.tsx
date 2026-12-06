"use client";

import { Lock } from "lucide-react";

import day from "dayjs";

export function DeadlineLockedBanner({
  dueDate,
}: {
  dueDate: Date | string | null | undefined;
}) {
  if (!dueDate) return null;
  const due = typeof dueDate === "string" ? new Date(dueDate) : dueDate;
  if (Number.isNaN(due.getTime())) return null;
  if (Date.now() > due.getTime()) return null;

  return (
    <div className="border-warning/30 bg-warning/12 text-foreground flex items-start gap-2 rounded-md border px-3 py-2 text-xs">
      <Lock className="text-warning mt-0.5 size-3.5 shrink-0" />
      <div>
        <div className="font-medium">
          Detailed results are locked until the deadline
        </div>
        <div className="text-muted-foreground">
          Specific test failures unlock {day(due).format("MMM D, h:mm A")}.
          Until then you can see how many tests passed but not which ones.
        </div>
      </div>
    </div>
  );
}
