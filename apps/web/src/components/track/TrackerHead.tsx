import { Parts } from "@tutly/ui/parts";

import { iconOf } from "./icons";

/** Name and facts of a tracker, with what can be done on the right. */
export function TrackerHead({
  icon,
  title,
  facts,
  children,
}: {
  icon: string;
  title: string;
  facts: React.ReactNode[];
  children?: React.ReactNode;
}) {
  const Icon = iconOf(icon);
  return (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-4 md:flex-nowrap">
      <span className="bg-soft grid size-14 shrink-0 place-items-center rounded-[27%] max-md:size-12">
        <Icon className="size-6.5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <h1 className="text-[1.375rem] leading-tight font-[650] tracking-[-0.035em] text-balance md:text-[1.625rem]">
          {title}
        </h1>
        <Parts className="text-muted-foreground mt-0.75">{facts}</Parts>
      </div>
      {children && (
        <div className="flex items-center gap-2 max-md:not-has-[>:only-child]:w-full">
          {children}
        </div>
      )}
    </header>
  );
}
