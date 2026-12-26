import { Skeleton } from "@tutly/ui/skeleton";

const TwoColumns = ({ children }: { children: React.ReactNode }) => (
  <div
    role="status"
    aria-label="Loading"
    className="mx-auto max-w-[73.5rem] lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:gap-10"
  >
    {children}
  </div>
);

/** The same places as on the page, so that nothing jumps. */
export const AssignmentsSkeleton = () => (
  <TwoColumns>
    <div>
      <div className="flex h-8.5 items-center gap-2">
        {["w-12", "w-20", "w-36", "w-22"].map((width) => (
          <Skeleton key={width} className={`h-8.5 rounded-full ${width}`} />
        ))}
      </div>
      <Skeleton className="mt-7 mb-2.5 h-6 w-20 rounded-md" />
      <div className="divide-line divide-y">
        {Array.from({ length: 5 }, (_, index) => (
          <div key={index} className="flex items-center gap-3.5 py-3.25">
            <Skeleton className="size-11 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-2/5 rounded-md" />
              <Skeleton className="h-3.5 w-1/4 rounded-md" />
            </div>
            <Skeleton className="h-10 w-20 rounded-full" />
          </div>
        ))}
      </div>
    </div>
    <Skeleton className="rounded-panel h-41 max-lg:mt-8" />
  </TwoColumns>
);

export const AssignmentSkeleton = () => (
  <TwoColumns>
    <div>
      <div className="mb-6 flex items-center gap-3 md:gap-4">
        <Skeleton className="size-11 rounded-[27%] md:size-14" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-7 w-64 max-w-full rounded-md" />
          <Skeleton className="h-4 w-48 rounded-md" />
        </div>
      </div>
      <div className="space-y-3 max-lg:hidden">
        <Skeleton className="h-4 w-full rounded-md" />
        <Skeleton className="h-4 w-11/12 rounded-md" />
        <Skeleton className="h-4 w-3/5 rounded-md" />
      </div>
    </div>
    <Skeleton className="rounded-panel h-64" />
  </TwoColumns>
);
