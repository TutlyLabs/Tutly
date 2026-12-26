import { Skeleton } from "@tutly/ui/skeleton";

import { TableSkeleton } from "../list/ListSkeleton";

export const OneSkeleton = () => (
  <div className="mx-auto max-w-[73.5rem]">
    <div className="flex items-center gap-4">
      <Skeleton className="size-11 rounded-full md:size-14" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-7 w-80 max-w-full rounded-lg" />
        <Skeleton className="h-4 w-48 rounded-md" />
      </div>
    </div>
    <div className="my-5 flex h-10 items-center gap-2">
      <Skeleton className="h-8.5 w-24 rounded-full" />
      <Skeleton className="h-8.5 w-24 rounded-full" />
    </div>
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:gap-10">
      <TableSkeleton />
      <Skeleton className="rounded-panel h-56 max-lg:mt-8" />
    </div>
  </div>
);
