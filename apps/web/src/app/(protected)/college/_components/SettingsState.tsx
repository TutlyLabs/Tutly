import { LoadError } from "@tutly/ui/load-error";
import { Skeleton } from "@tutly/ui/skeleton";

export function SettingsState({
  isFailed,
  onRetry,
}: {
  isFailed: boolean;
  onRetry: () => void;
}) {
  if (isFailed) return <LoadError className="mt-7" onRetry={onRetry} />;
  return (
    <div aria-hidden className="mt-7 grid gap-6">
      <Skeleton className="rounded-box size-18" />
      <Skeleton className="h-11.5 w-full max-w-100" />
      <Skeleton className="h-11.5 w-full max-w-100" />
    </div>
  );
}
