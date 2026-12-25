import { Skeleton } from "@tutly/ui/skeleton";

import { RowsSkeleton } from "../../../courses/_components/student/CourseSkeleton";

export function StaffHomeSkeleton() {
  return (
    <div className="mx-auto max-w-[73.5rem]" aria-busy>
      <div className="flex items-center gap-3">
        <Skeleton className="size-10 rounded-[27%]" />
        <div className="flex flex-col gap-2">
          <Skeleton className="h-4 w-48 rounded-full" />
          <Skeleton className="h-3 w-36 rounded-full" />
        </div>
      </div>
      <div className="gap-x-10 lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem]">
        <RowsSkeleton rows={6} />
        <div className="mt-9 flex flex-col gap-4">
          <Skeleton className="rounded-panel h-41" />
          <Skeleton className="rounded-panel h-58" />
        </div>
      </div>
    </div>
  );
}
