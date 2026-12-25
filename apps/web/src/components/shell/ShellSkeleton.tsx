import { Skeleton } from "@tutly/ui/skeleton";

/** The frame before the account is known, in the sizes of the real one. */
export function ShellSkeleton({ children }: { children?: React.ReactNode }) {
  return (
    <div className="bg-background flex h-dvh w-full overflow-hidden" aria-busy>
      <div className="hidden w-55 shrink-0 flex-col pt-6 pr-3.5 pb-5 pl-5.5 md:flex lg:max-h-[900px]">
        <div className="mb-6 flex items-center gap-2.5 px-2">
          <Skeleton className="size-8.5 rounded-[10px]" />
          <Skeleton className="h-5 w-16 rounded-full" />
        </div>
        {[3, 4, 4].map((rows, group) => (
          <div key={group} className="mb-6">
            {Array.from({ length: rows }, (_, i) => (
              <div key={i} className="flex h-10 items-center gap-3 px-3">
                <Skeleton className="size-5 rounded-md" />
                <Skeleton className="h-3.5 w-24 rounded-full" />
              </div>
            ))}
          </div>
        ))}
        <div className="mt-auto flex items-center gap-2.5 py-1.5 pl-2">
          <Skeleton className="size-8.5 rounded-full" />
          <Skeleton className="h-3.5 w-24 rounded-full" />
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="shrink-0 px-4 pt-[env(safe-area-inset-top)] md:pr-10 md:pl-7">
          <div className="flex h-15 items-center gap-3.5 md:h-20 md:gap-2.5">
            <Skeleton className="size-8.5 rounded-[10px] md:hidden" />
            <Skeleton className="hidden h-4.5 w-56 rounded-full md:block" />
            <span className="mr-auto" />
            <Skeleton className="hidden size-10.5 rounded-full md:block" />
            <Skeleton className="hidden size-10.5 rounded-full md:block" />
            <Skeleton className="hidden size-10.5 rounded-full md:block" />
            <Skeleton className="size-8 rounded-full md:hidden" />
          </div>
        </div>
        <div className="flex-1 overflow-hidden px-4 md:pr-10 md:pl-7">
          {children}
        </div>
      </div>
      <div className="bg-background border-line fixed inset-x-0 bottom-0 flex border-t pb-[env(safe-area-inset-bottom)] md:hidden">
        {Array.from({ length: 5 }, (_, i) => (
          <div
            key={i}
            className="flex h-16 flex-1 flex-col items-center justify-center gap-1.5"
          >
            <Skeleton className="size-5.5 rounded-md" />
            <Skeleton className="h-2.5 w-9 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
