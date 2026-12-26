import { Skeleton } from "@tutly/ui/skeleton";

export const ScreenSkeleton = () => (
  <div
    role="status"
    aria-label="Loading"
    className="flex h-dvh flex-col gap-3 p-3 md:px-5 md:pb-5"
  >
    <div className="flex h-11 items-center gap-4">
      <Skeleton className="size-9.5 rounded-full" />
      <Skeleton className="h-5 w-56 rounded-md" />
      <Skeleton className="ml-auto h-10 w-36 rounded-full" />
    </div>
    <div className="min-h-0 flex-1 md:grid md:grid-cols-[minmax(0,1fr)_21.5rem] md:gap-4 lg:grid-cols-[14.75rem_minmax(0,1fr)_21.5rem]">
      <div className="space-y-3 py-2 max-lg:hidden">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-9 rounded-xl" />
        ))}
      </div>
      <Skeleton className="rounded-panel max-md:h-[62dvh]" />
      <Skeleton className="rounded-panel max-md:hidden" />
    </div>
  </div>
);
