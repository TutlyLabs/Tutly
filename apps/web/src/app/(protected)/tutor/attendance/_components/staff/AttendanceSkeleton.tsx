import { Skeleton } from "@tutly/ui/skeleton";

import { WithSide } from "../reports/Steps";

/** The same places as on the page, so that nothing jumps. */
export function AttendanceSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="mx-auto max-w-[73.5rem]">
      <div className="mb-5 flex h-10 items-center gap-2">
        <Skeleton className="h-8.5 w-28 rounded-full" />
        <Skeleton className="h-8.5 w-20 rounded-full" />
      </div>
      <WithSide side={<Skeleton className="rounded-panel h-52" />}>
        <Skeleton className="rounded-panel h-40 md:h-31" />
        <Skeleton className="mt-9 mb-2.5 h-6 w-24 rounded-md" />
        <div className="divide-line divide-y">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="flex items-center gap-3.5 py-3.25">
              <Skeleton className="size-11 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-2/5 rounded-md" />
                <Skeleton className="h-3.5 w-1/4 rounded-md" />
              </div>
              <Skeleton className="h-8.5 w-20 rounded-full" />
            </div>
          ))}
        </div>
      </WithSide>
    </div>
  );
}

export const ClassSkeleton = () => (
  <div role="status" aria-label="Loading" className="mx-auto max-w-[73.5rem]">
    <div className="mb-6.5 flex items-center gap-3 md:gap-4">
      <Skeleton className="size-10 rounded-full md:size-14" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-7 w-48 rounded-md" />
        <Skeleton className="h-4 w-72 max-w-full rounded-md" />
      </div>
    </div>
    <Skeleton className="h-3 rounded-[4px]" />
    <Skeleton className="mt-3.5 h-13 w-72 rounded-md" />
    <Skeleton className="mt-8 mb-5 h-10 w-88 max-w-full rounded-full" />
    <PeopleSkeleton />
  </div>
);

export const PeopleSkeleton = () => (
  <div role="status" aria-label="Loading" className="divide-line divide-y">
    {Array.from({ length: 8 }, (_, index) => (
      <div key={index} className="flex items-center gap-3.5 py-2.5">
        <Skeleton className="size-10 rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-40 rounded-md" />
          <Skeleton className="h-3.5 w-24 rounded-md" />
        </div>
        <Skeleton className="h-5.5 w-32 rounded-full" />
      </div>
    ))}
  </div>
);
