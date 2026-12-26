import { Parts } from "@tutly/ui/parts";

import { CourseLogo } from "./CourseLogo";

export function CourseHead({
  title,
  facts,
  children,
}: {
  title: string;
  facts: React.ReactNode[];
  /** Buttons, on a phone below the name. */
  children?: React.ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-center gap-4 md:flex-nowrap">
      <CourseLogo title={title} size={56} />
      <div className="min-w-0 flex-1">
        <h1 className="text-[1.375rem] leading-tight font-[650] tracking-[-0.035em] text-balance md:text-[1.625rem]">
          {title}
        </h1>
        <Parts className="text-muted-foreground mt-0.75">{facts}</Parts>
      </div>
      {children && (
        <div className="flex items-center gap-2 max-md:w-full">{children}</div>
      )}
    </header>
  );
}
