import { Skeleton } from "@tutly/ui/skeleton";

import { RowsSkeleton } from "../../../courses/_components/student/CourseSkeleton";

export function StudentHomeSkeleton() {
  return (
    <div className="mx-auto max-w-[73.5rem]" aria-busy>
      <div className="flex items-center gap-3">
        <Skeleton className="size-10 rounded-[27%]" />
        <div className="flex flex-col gap-2">
          <Skeleton className="h-4 w-52 rounded-full" />
          <Skeleton className="h-3 w-28 rounded-full" />
        </div>
      </div>
      <div className="gap-x-10 lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem]">
        <div>
          <RowsSkeleton rows={3} />
          <RowsSkeleton rows={2} />
        </div>
        <div className="mt-5 flex flex-col gap-4">
          <Skeleton className="rounded-panel h-33" />
          <Skeleton className="rounded-panel h-42" />
          <Skeleton className="rounded-panel h-28" />
        </div>
      </div>
    </div>
  );
}
