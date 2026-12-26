import { PhoneTitle } from "@/components/shell/PhoneTitle";
import { Skeleton } from "@tutly/ui/skeleton";
import { cn } from "@tutly/utils";

export const StartFrame = ({ children }: { children: React.ReactNode }) => (
  <div className="max-w-[52rem]">
    <PhoneTitle>Playgrounds</PhoneTitle>
    {children}
  </div>
);

export const StartSkeleton = () => (
  <StartFrame>
    <div role="status" aria-label="Loading">
      <Skeleton className="mb-2.5 h-6 w-28 rounded-md" />
      <div className="divide-line divide-y">
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className="flex items-center gap-3.5 py-3.25">
            <Skeleton className="rounded-item size-11" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-2/5 rounded-md" />
              <Skeleton className="h-3.5 w-1/4 rounded-md" />
            </div>
          </div>
        ))}
      </div>
      <Skeleton className="mt-9 mb-2.5 h-6 w-14 rounded-md" />
      <div className="grid gap-x-10 gap-y-1 md:grid-cols-2">
        {Array.from({ length: 6 }, (_, index) => (
          <div
            key={index}
            className={cn(
              "flex items-center gap-3.5 py-2",
              index >= 4 && "max-md:hidden",
            )}
          >
            <Skeleton className="rounded-item size-11" />
            <Skeleton className="h-4 w-1/2 rounded-md" />
          </div>
        ))}
      </div>
    </div>
  </StartFrame>
);
