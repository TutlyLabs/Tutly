import { Skeleton } from "@tutly/ui/skeleton";

export const PAGE =
  "mx-auto grid max-w-[73.5rem] grid-cols-[minmax(0,1fr)] items-start gap-x-10 gap-y-7 lg:grid-cols-[minmax(0,1fr)_19.5rem]";

export const PracticeSkeleton = () => (
  <div className={PAGE}>
    <div className="grid content-start gap-4">
      <Skeleton className="h-9 w-2/3 rounded-full" />
      {Array.from({ length: 6 }, (_, row) => (
        <Skeleton key={row} className="h-13 rounded-2xl" />
      ))}
    </div>
    <Skeleton className="rounded-panel h-60 max-lg:order-first" />
  </div>
);
