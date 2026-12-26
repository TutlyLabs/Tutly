import { Skeleton } from "@tutly/ui/skeleton";

export const PeopleSkeleton = () => (
  <div role="status" aria-label="Loading" className="divide-line divide-y">
    {Array.from({ length: 8 }, (_, index) => (
      <div key={index} className="flex items-center gap-3.5 py-2.75">
        <Skeleton className="size-10 rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-44 rounded-md" />
          <Skeleton className="h-3.5 w-24 rounded-md" />
        </div>
        <Skeleton className="h-4 w-40 rounded-md max-md:hidden" />
        <Skeleton className="h-4 w-20 rounded-md" />
      </div>
    ))}
  </div>
);
