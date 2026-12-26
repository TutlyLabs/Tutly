import { Skeleton } from "@tutly/ui/skeleton";

export const ExerciseSkeleton = () => (
  <div className="grid h-full min-h-0 gap-2 px-4 pb-4 md:grid-cols-[minmax(0,1fr)_minmax(0,2.1fr)] md:pl-6">
    <div className="grid content-start gap-3 pt-14 pr-7">
      <Skeleton className="h-7 w-1/2" />
      <Skeleton className="h-4 w-1/3" />
      <Skeleton className="mt-3 h-24" />
      <Skeleton className="h-24" />
    </div>
    <Skeleton className="rounded-panel max-md:hidden" />
  </div>
);
