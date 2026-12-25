import { Skeleton } from "@tutly/ui/skeleton";

import { RowsSkeleton } from "../../../_components/student/CourseSkeleton";

export function ClassSkeleton() {
  return (
    <div
      aria-busy
      className="mx-auto grid max-w-[73.5rem] grid-cols-[minmax(0,1fr)] max-md:-mx-4 md:gap-4 lg:grid-cols-[minmax(0,1fr)_21.75rem]"
    >
      <Skeleton className="md:rounded-panel aspect-video rounded-none" />
      <Skeleton className="rounded-panel hidden lg:block" />
      <div className="mt-4 max-md:mx-4 lg:col-span-2 lg:mt-1.5">
        <Skeleton className="h-6.5 w-3/5 rounded-full" />
        <Skeleton className="mt-2.5 h-4 w-2/5 rounded-full" />
        <RowsSkeleton rows={3} />
      </div>
    </div>
  );
}
