import { Skeleton } from "@tutly/ui/skeleton";

export const RowsSkeleton = () => (
  <div role="status" aria-label="Loading" className="divide-line divide-y">
    {Array.from({ length: 6 }, (_, index) => (
      <div key={index} className="flex items-center gap-3.5 py-3.25">
        <Skeleton className="size-10.5 rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-40 rounded-md" />
          <Skeleton className="h-3.5 w-56 max-w-full rounded-md" />
        </div>
        <Skeleton className="h-8.5 w-16 rounded-full" />
      </div>
    ))}
  </div>
);

export const MarkingSkeleton = () => (
  <div className="mx-auto max-w-[73.5rem]">
    <div className="mb-5 flex h-10 items-center gap-2">
      <Skeleton className="h-8.5 w-24 rounded-full" />
      <Skeleton className="h-8.5 w-24 rounded-full" />
    </div>
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:gap-10">
      <RowsSkeleton />
      <Skeleton className="rounded-panel h-32 max-lg:mt-8" />
    </div>
  </div>
);
