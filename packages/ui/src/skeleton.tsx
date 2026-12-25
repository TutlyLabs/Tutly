import { cn } from "@tutly/utils";

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn(
        "look:animate-none animate-pulse rounded-md bg-(--skeleton) dark:bg-(--skeleton)",
        className,
      )}
      {...props}
    />
  );
}

export { Skeleton };
