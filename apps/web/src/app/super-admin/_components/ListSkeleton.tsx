import { Skeleton } from "@tutly/ui/skeleton";

export const ListSkeleton = ({ rows = 5 }: { rows?: number }) => (
  <div aria-hidden className="divide-line divide-y">
    {Array.from({ length: rows }, (_, index) => (
      <div key={index} className="flex items-center gap-3.5 py-3.25">
        <Skeleton className="size-10 shrink-0 rounded-full" />
        <Skeleton className="h-9 w-full max-w-72" />
      </div>
    ))}
  </div>
);
