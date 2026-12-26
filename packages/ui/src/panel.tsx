import * as React from "react";

import { cn } from "@tutly/utils";

/** One closed thought beside the page. Never a panel inside a panel. */
export function Panel({
  title,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<"section">, "title"> & {
  title?: React.ReactNode;
}) {
  return (
    <section
      data-slot="panel"
      className={cn("bg-panel rounded-panel px-5 py-4.5", className)}
      {...props}
    >
      {title && (
        <h2 className="mb-2 text-base font-semibold tracking-[-0.015em]">
          {title}
        </h2>
      )}
      {children}
    </section>
  );
}

/** Names on the left, values on the right. */
export function Facts({
  items,
}: {
  items: { name: React.ReactNode; value: React.ReactNode }[];
}) {
  return (
    <dl>
      {items.map(({ name, value }, index) => (
        <div
          key={index}
          className="flex justify-between gap-3 py-1.5 text-[0.90625rem]"
        >
          <dt className="text-muted-foreground">{name}</dt>
          <dd className="shrink-0 font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** "12 of 14", the second number quiet. */
export function OutOf({ value, of }: { value: number; of: number }) {
  return (
    <>
      {value} <span className="text-muted-foreground font-normal">of {of}</span>
    </>
  );
}
