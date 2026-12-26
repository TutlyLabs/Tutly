import { ExerciseSkeleton } from "@/components/exercise/ExerciseSkeleton";
import { Skeleton } from "@tutly/ui/skeleton";

export const SolveSkeleton = () => (
  <div className="flex h-full flex-col">
    <div className="flex h-14 shrink-0 items-center px-5 md:h-16">
      <Skeleton className="h-5 w-40" />
    </div>
    <div className="min-h-0 flex-1">
      <ExerciseSkeleton />
    </div>
  </div>
);
