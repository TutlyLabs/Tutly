import { cn } from "@tutly/utils";

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden
      className={cn(
        "bg-secondary/80 relative overflow-hidden rounded-md",
        "after:animate-shimmer after:absolute after:inset-0 after:-translate-x-full after:bg-linear-to-r after:from-transparent after:via-white/70 after:to-transparent dark:after:via-white/[0.06]",
        className,
      )}
      {...props}
    />
  );
}

/** A text line: the box keeps the line height, the bar keeps the x-height. */
function SkeletonLine({
  className,
  lineClassName = "h-5",
}: {
  className?: string;
  lineClassName?: string;
}) {
  return (
    <div className={cn("flex items-center", lineClassName)}>
      <Skeleton className={cn("h-3 w-full rounded-sm", className)} />
    </div>
  );
}

export { Skeleton, SkeletonLine };
