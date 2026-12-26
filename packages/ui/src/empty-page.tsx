import { cn } from "@tutly/utils";

import type { EmptyThing } from "./empty-state";

/** For a page that has nothing to show at all. */
export function EmptyPage({
  thing,
  title,
  children,
  action,
  className,
}: {
  thing: EmptyThing;
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      data-slot="panel"
      className={cn(
        "bg-panel rounded-panel grid min-h-110 content-center justify-items-center px-6 py-10 text-center",
        className,
      )}
    >
      <img
        src={`/figures/things/${thing}.webp`}
        alt=""
        width={112}
        height={112}
      />
      <h2 className="text-title mt-4.5">{title}</h2>
      {children && (
        <p className="text-muted-foreground mt-1.5 max-w-100 text-base text-balance">
          {children}
        </p>
      )}
      {action && <div className="mt-5.5">{action}</div>}
    </section>
  );
}
