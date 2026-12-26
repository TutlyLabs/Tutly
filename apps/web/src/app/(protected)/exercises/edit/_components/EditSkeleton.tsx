import { Skeleton } from "@tutly/ui/skeleton";

export const PAGE =
  "mx-auto grid max-w-[73.5rem] gap-10 lg:grid-cols-[minmax(0,1fr)_19.5rem]";

export const EditSkeleton = () => (
  <div className={PAGE}>
    <div className="grid content-start gap-6">
      <Skeleton className="h-11 rounded-[0.875rem]" />
      <Skeleton className="h-52 rounded-[0.875rem]" />
      <Skeleton className="h-44 rounded-[0.875rem]" />
    </div>
    <Skeleton className="rounded-panel h-64" />
  </div>
);
