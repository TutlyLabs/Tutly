import { Skeleton } from "@tutly/ui/skeleton";

export function CourseSkeleton() {
  return (
    <div className="mx-auto max-w-[73.5rem]" aria-busy>
      <div className="flex flex-wrap items-center gap-4 md:flex-nowrap">
        <Skeleton className="size-14 rounded-[27%]" />
        <div className="flex h-14 flex-1 flex-col justify-center gap-2.5">
          <Skeleton className="h-5 w-3/5 rounded-full" />
          <Skeleton className="h-3.5 w-2/5 rounded-full" />
        </div>
        <Skeleton className="h-11.5 w-full rounded-full md:h-10 md:w-40" />
      </div>
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_21.5rem] lg:gap-12">
        <RowsSkeleton rows={5} />
        <RowsSkeleton rows={2} />
      </div>
    </div>
  );
}

export function RowsSkeleton({ rows }: { rows: number }) {
  return (
    <div>
      <Skeleton className="mt-9 mb-2.5 h-5.75 w-36 rounded-full" />
      <div className="divide-line divide-y">
        {Array.from({ length: rows }, (_, row) => (
          <div key={row} className="flex items-center gap-3 py-3.25 md:gap-3.5">
            <Skeleton className="size-10 rounded-full" />
            <div className="flex h-10.5 flex-1 flex-col justify-center gap-2">
              <Skeleton className="h-3.5 w-3/5 rounded-full" />
              <Skeleton className="h-3 w-2/5 rounded-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
