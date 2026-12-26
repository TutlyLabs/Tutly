import { PhoneTitle } from "@/components/shell/PhoneTitle";
import { Skeleton } from "@tutly/ui/skeleton";

import { RowsSkeleton } from "../../../courses/_components/student/CourseSkeleton";

export function ReportSkeleton({ onlyBody }: { onlyBody?: boolean }) {
  return (
    <div className="mx-auto max-w-[73.5rem]" aria-busy>
      {!onlyBody && (
        <>
          <PhoneTitle>Reports</PhoneTitle>
          <div className="mb-4 flex h-9 items-center justify-between">
            <Skeleton className="h-9 w-52 rounded-full" />
            <Skeleton className="h-9 w-56 rounded-full max-md:hidden" />
          </div>
        </>
      )}
      <Skeleton className="rounded-panel h-22" />
      <Skeleton className="mt-9 h-52 rounded-xl" />
      <RowsSkeleton rows={5} />
    </div>
  );
}
