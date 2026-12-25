import { Progress } from "@tutly/ui/progress";
import { cn } from "@tutly/utils";

/** "327 of 442" with the bar below it. */
export function ShareBar({
  value,
  max,
  label,
  className,
}: {
  value: number;
  max: number;
  /** What is counted, for a screen reader. */
  label: string;
  className?: string;
}) {
  return (
    <div className={cn("shrink-0", className)}>
      <p className="text-muted-foreground mb-1.75 text-[0.84375rem] leading-tight">
        <b className="text-foreground text-[0.9375rem] font-semibold">
          {value}
        </b>{" "}
        of {max}
      </p>
      <Progress value={value} max={max} label={label} />
    </div>
  );
}
