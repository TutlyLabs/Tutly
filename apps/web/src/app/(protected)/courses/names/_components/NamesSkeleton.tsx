import { Skeleton } from "@tutly/ui/skeleton";

export function NamesSkeleton() {
  return (
    <div className="mx-auto max-w-[73.5rem]" aria-busy>
      <div className="mb-3 flex h-11 items-center justify-between">
        <Skeleton className="h-9 w-48 rounded-full" />
        <Skeleton className="h-10 w-28 rounded-full" />
      </div>
      <div className="gap-x-10 lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem]">
        <div>
          {Array.from({ length: 8 }, (_, i) => (
            <div
              key={i}
              className="grid grid-cols-[2.5rem_minmax(0,1fr)] items-center gap-x-3.5 gap-y-1.5 py-2.25 md:grid-cols-[2.5rem_7.25rem_minmax(0,1fr)]"
            >
              <Skeleton className="size-10 rounded-full" />
              <Skeleton className="h-3 w-20 rounded-full" />
              <Skeleton className="h-11.5 rounded-xl max-md:col-span-2" />
            </div>
          ))}
        </div>
        <Skeleton className="rounded-panel h-31 max-lg:mt-7" />
      </div>
    </div>
  );
}
