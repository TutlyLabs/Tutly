"use client";

import * as React from "react";
import { RotateCw } from "lucide-react";

import { cn } from "@tutly/utils";

import type { IllustrationName } from "./illustration";
import { Button } from "./button";
import { Illustration } from "./illustration";

export interface EmptyStateProps {
  title: string;
  description?: React.ReactNode;
  illustration?: IllustrationName;
  action?: React.ReactNode;
  /** `page` fills a screen, `panel` a card, `compact` one widget among many. */
  size?: "page" | "panel" | "compact";
  className?: string;
}

export function EmptyState({
  title,
  description,
  illustration,
  action,
  size = "panel",
  className,
}: EmptyStateProps) {
  if (size === "compact") {
    return (
      <div
        data-slot="empty-state"
        className={cn("flex flex-col items-start gap-1 py-1", className)}
      >
        <p className="text-foreground text-sm font-medium">{title}</p>
        {description && (
          <p className="text-muted-foreground max-w-[44ch] text-[13px] leading-5">
            {description}
          </p>
        )}
        {action && <div className="mt-2 flex flex-wrap gap-2">{action}</div>}
      </div>
    );
  }

  const page = size === "page";
  return (
    <div
      data-slot="empty-state"
      className={cn(
        "flex flex-col items-center justify-center text-center",
        page ? "min-h-[420px] px-6 py-16" : "px-6 py-10",
        className,
      )}
    >
      {illustration && (
        <Illustration
          name={illustration}
          className={page ? "h-36 w-52" : "h-24 w-36"}
        />
      )}
      <p
        className={cn(
          "text-foreground mt-5",
          page ? "text-title" : "text-heading",
        )}
      >
        {title}
      </p>
      {description && (
        <p className="text-muted-foreground mt-1.5 max-w-[46ch] text-sm leading-6 text-pretty">
          {description}
        </p>
      )}
      {action && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {action}
        </div>
      )}
    </div>
  );
}

type PresetProps = Partial<Omit<EmptyStateProps, "illustration">>;

/** Items exist, but the current search or filters hide all of them. */
export function NoResults({
  onClear,
  clearLabel = "Clear filters",
  ...props
}: PresetProps & { onClear?: () => void; clearLabel?: string }) {
  return (
    <EmptyState
      illustration="lens"
      title="Nothing matches"
      description="Try a shorter search, or remove a filter to see more."
      action={
        onClear && (
          <Button variant="outline" onClick={onClear}>
            {clearLabel}
          </Button>
        )
      }
      {...props}
    />
  );
}

export function ErrorState({
  onRetry,
  retrying,
  ...props
}: PresetProps & { onRetry?: () => void; retrying?: boolean }) {
  return (
    <div role="alert">
      <EmptyState
        illustration="unplugged"
        title="This didn't load"
        description="Check your connection and try again. Nothing you saved is lost."
        action={
          onRetry && (
            <Button variant="outline" onClick={onRetry} disabled={retrying}>
              <RotateCw className={cn(retrying && "animate-spin")} />
              Try again
            </Button>
          )
        }
        {...props}
      />
    </div>
  );
}

export function NoAccess(props: PresetProps) {
  return (
    <EmptyState
      illustration="shield"
      title="You don't have access to this"
      description="Ask your instructor or an administrator if you think you should."
      {...props}
    />
  );
}
