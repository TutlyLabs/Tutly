import * as React from "react";

import { cn } from "@tutly/utils";

type PanelProps = React.ComponentProps<"section"> & {
  /** `outline` holds the main content, `well` supports it, `plain` has no box. */
  variant?: "outline" | "well" | "plain";
};

export function Panel({
  variant = "outline",
  className,
  ...props
}: PanelProps) {
  return (
    <section
      data-slot="panel"
      data-variant={variant}
      className={cn(
        "group/panel flex min-w-0 flex-col",
        variant === "outline" && "bg-card rounded-2xl border",
        variant === "well" && "bg-well rounded-2xl",
        className,
      )}
      {...props}
    />
  );
}

export function PanelHeader({
  title,
  description,
  action,
  count,
  id,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  count?: number;
  id?: string;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "flex min-h-8 items-start justify-between gap-3 px-6 pt-5 group-data-[variant=plain]/panel:px-0 group-data-[variant=plain]/panel:pt-0",
        className,
      )}
    >
      <div className="min-w-0">
        <h2 id={id} className="text-heading flex items-center gap-2">
          {title}
          {count !== undefined && (
            <span className="text-muted-foreground text-sm font-medium">
              {count}
            </span>
          )}
        </h2>
        {description && (
          <p className="text-muted-foreground mt-0.5 text-[13px] leading-5">
            {description}
          </p>
        )}
      </div>
      {action && <div className="-mt-1 shrink-0">{action}</div>}
    </header>
  );
}

export function PanelBody({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "px-6 pt-4 pb-6 group-data-[variant=plain]/panel:px-0 group-data-[variant=plain]/panel:pb-0",
        className,
      )}
      {...props}
    />
  );
}
