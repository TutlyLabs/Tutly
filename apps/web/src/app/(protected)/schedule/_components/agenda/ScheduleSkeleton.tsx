import { Skeleton } from "@tutly/ui/skeleton";

export function AgendaSkeleton({ days = 4 }: { days?: number }) {
  return (
    <div className="divide-line divide-y" aria-hidden>
      {Array.from({ length: days }, (_, index) => (
        <div
          key={index}
          className="flex items-center gap-4 py-3.5 max-md:flex-wrap"
        >
          <Skeleton className="size-11 shrink-0 rounded-full" />
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-1/2 max-md:w-full" />
        </div>
      ))}
    </div>
  );
}

export function ScheduleSkeleton() {
  return (
    <div role="status" className="mx-auto max-w-[73.5rem]">
      <span className="sr-only">Loading</span>
      <Skeleton className="mb-9 h-8 w-40 rounded-full" />
      <AgendaSkeleton />
    </div>
  );
}
