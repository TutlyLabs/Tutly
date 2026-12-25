import { Skeleton } from "@tutly/ui/skeleton";

/** The boxes of the usual page: one course, work beside the classes. */
export function HomeSkeleton() {
  return (
    <div className="mx-auto max-w-[73.5rem]" aria-busy>
      <Skeleton className="rounded-panel h-[31.375rem] md:h-95" />
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_21.5rem] lg:gap-12">
        <Rows button />
        <Rows />
      </div>
    </div>
  );
}

function Rows({ button }: { button?: boolean }) {
  return (
    <div>
      <Skeleton className="mt-9 mb-2.5 h-5.75 w-28 rounded-full" />
      <div className="divide-line divide-y">
        {[0, 1, 2].map((row) => (
          <div key={row} className="flex items-center gap-3 py-3.25 md:gap-3.5">
            <Skeleton className="size-10 rounded-full" />
            <div className="flex h-10.5 flex-1 flex-col justify-center gap-2">
              <Skeleton className="h-3.5 w-3/5 rounded-full" />
              <Skeleton className="h-3 w-2/5 rounded-full" />
            </div>
            {button && <Skeleton className="h-9 w-18 rounded-full md:h-10" />}
          </div>
        ))}
      </div>
    </div>
  );
}
