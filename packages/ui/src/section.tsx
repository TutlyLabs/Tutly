import * as React from "react";
import { Slot } from "@radix-ui/react-slot";

import { cn } from "@tutly/utils";

export function Section({
  title,
  aside,
  className,
  children,
}: {
  title: React.ReactNode;
  /** At the end of the heading: a SectionAction or a few words. */
  aside?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section data-slot="section" className={cn("mt-9", className)}>
      <div className="mb-2.5 flex items-baseline justify-between gap-2.5">
        <h2 className="text-section">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** The quiet link or button beside a section title. */
export function SectionAction({
  asChild,
  className,
  ...props
}: React.ComponentProps<"button"> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      {...(!asChild && { type: "button" })}
      className={cn(
        "text-muted-foreground text-small hover:text-foreground relative cursor-pointer font-medium transition-colors duration-150 after:absolute after:-inset-3",
        className,
      )}
      {...props}
    />
  );
}
