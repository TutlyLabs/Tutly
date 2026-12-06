import type { LucideIcon } from "lucide-react";

import { Card } from "@tutly/ui/card";
import { Skeleton } from "@tutly/ui/skeleton";

export function StatTileGrid({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">{children}</div>
  );
}

export function StatTile({
  icon: Icon,
  value,
  label,
}: {
  icon: LucideIcon;
  value: number | string;
  label: string;
}) {
  return (
    <Card className="flex min-w-0 items-center gap-3 p-4 sm:p-5">
      <div
        aria-hidden
        className="bg-primary/10 text-primary grid size-9 shrink-0 place-items-center rounded-lg"
      >
        <Icon className="size-5" />
      </div>
      <div className="min-w-0">
        <p className="text-foreground text-2xl leading-none font-semibold tabular-nums">
          {value}
        </p>
        <p className="text-muted-foreground mt-1.5 truncate text-sm">{label}</p>
      </div>
    </Card>
  );
}

export function StatTileSkeleton() {
  return (
    <Card className="flex items-center gap-3 p-4 sm:p-5">
      <Skeleton className="size-9 shrink-0 rounded-lg" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-6 w-16" />
        <Skeleton className="h-4 w-32" />
      </div>
    </Card>
  );
}
