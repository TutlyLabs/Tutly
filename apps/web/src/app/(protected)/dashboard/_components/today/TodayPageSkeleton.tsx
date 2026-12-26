import { Skeleton } from "@tutly/ui/skeleton";

import { RowsSkeleton } from "../../../courses/_components/student/CourseSkeleton";

export function TodayPageSkeleton() {
  return (
    <div className="mx-auto max-w-[73.5rem]" aria-busy>
      <div className="gap-x-10 lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem]">
        <div>
          <div className="flex h-8.5 items-center gap-2">
            {[20, 18, 18].map((width, index) => (
              <Skeleton
                key={index}
                className="h-8.5 rounded-full"
                style={{ width: `${width / 4}rem` }}
              />
            ))}
          </div>
          <Skeleton className="mt-4.5 h-12.5 rounded-2xl max-md:hidden" />
          <div className="-mt-2.5 max-md:-mt-4.5">
            <RowsSkeleton rows={5} />
          </div>
        </div>
        <Skeleton className="rounded-panel h-33 max-lg:mt-7" />
      </div>
    </div>
  );
}
