import { cn } from "@tutly/utils";

/** The round mark at the start of a row: a class number or a status icon. */
export function StatusMark({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "bg-soft text-muted-foreground grid size-10 shrink-0 place-items-center rounded-full text-[0.90625rem] font-semibold [&_svg]:size-4.75",
        className,
      )}
    >
      {children}
    </span>
  );
}
