import * as React from "react";

import { cn } from "@tutly/utils";

import { Skeleton } from "./skeleton";

export function PageHeader({
  title,
  description,
  eyebrow,
  actions,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  eyebrow?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between sm:gap-6",
        className,
      )}
    >
      <div className="min-w-0">
        {eyebrow && (
          <div className="text-muted-foreground mb-1.5 text-[13px] leading-5">
            {eyebrow}
          </div>
        )}
        <h1 className="text-title text-foreground">{title}</h1>
        {description && (
          <div className="text-muted-foreground mt-1 max-w-[68ch] text-sm leading-6">
            {description}
          </div>
        )}
      </div>
      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {actions}
        </div>
      )}
    </header>
  );
}

export function PageHeaderSkeleton({
  eyebrow,
  actions,
  className,
}: {
  eyebrow?: boolean;
  actions?: boolean;
  className?: string;
}) {
  return (
    <PageHeader
      className={className}
      eyebrow={eyebrow && <Skeleton className="my-1 h-3 w-32" />}
      title={<Skeleton className="my-1 h-[22px] w-52" />}
      description={<Skeleton className="my-1.5 h-3 w-72 max-w-full" />}
      actions={actions && <Skeleton className="h-9 w-32 rounded-lg" />}
    />
  );
}
