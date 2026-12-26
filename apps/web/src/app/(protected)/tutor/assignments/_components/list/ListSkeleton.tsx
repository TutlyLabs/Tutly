import { Skeleton } from "@tutly/ui/skeleton";

export const TableSkeleton = () => (
  <div role="status" aria-label="Loading">
    <Skeleton className="mb-3 h-5 w-28 rounded-md" />
    <div className="divide-line divide-y">
      {Array.from({ length: 7 }, (_, index) => (
        <div key={index} className="flex items-center gap-3.5 py-3.25">
          <Skeleton className="size-10 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-56 max-w-full rounded-md" />
            <Skeleton className="h-3.5 w-20 rounded-md" />
          </div>
          <Skeleton className="h-4 w-20 rounded-md max-md:hidden" />
        </div>
      ))}
    </div>
  </div>
);

export const ListSkeleton = () => (
  <div className="mx-auto max-w-[73.5rem]">
    <div className="mb-5 flex h-10 items-center justify-between gap-2">
      <Skeleton className="h-8.5 w-40 rounded-full" />
      <Skeleton className="h-10 w-24 rounded-full" />
    </div>
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:gap-10">
      <TableSkeleton />
      <Skeleton className="rounded-panel h-40 max-lg:mt-8" />
    </div>
  </div>
);
