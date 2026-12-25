import { Check } from "lucide-react";

import { cn } from "@tutly/utils";

const STEPS = ["Classes", "Names", "Saved"];

export function Steps({ now }: { now: number }) {
  return (
    <ol className="mb-6.5 flex gap-2.5">
      {STEPS.map((step, index) => (
        <li
          key={step}
          aria-current={index === now ? "step" : undefined}
          className={cn(
            "text-muted-foreground flex items-center gap-2 text-[0.90625rem] font-medium",
            index > 0 &&
              "before:bg-line before:mr-0.5 before:h-px before:w-3.5 md:before:w-7",
            index <= now && "text-foreground",
            index === now && "font-semibold",
          )}
        >
          <span
            aria-hidden
            className={cn(
              "bg-soft grid size-6 place-items-center rounded-full text-[0.8125rem] font-semibold",
              index === now && "bg-primary text-primary-foreground",
            )}
          >
            {index < now ? <Check className="size-3.25" /> : index + 1}
          </span>
          {step}
        </li>
      ))}
    </ol>
  );
}

export function StepHead({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <header className="mb-3.5">
      <h2 className="text-title">{title}</h2>
      {children}
    </header>
  );
}

/** What to do on the left, the summary with the one filled button beside it. */
export function WithSide({
  side,
  children,
}: {
  side: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:gap-10">
      <div className="min-w-0">{children}</div>
      <aside className="max-lg:mt-7">{side}</aside>
    </div>
  );
}
