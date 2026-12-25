"use client";

import * as React from "react";
import { Slot } from "@radix-ui/react-slot";

import { cn } from "@tutly/utils";

import { Label } from "./label";

/** Links a label, hint and error to the single control passed as its child. */
export function Field({
  label,
  hint,
  error,
  optional,
  trailing,
  className,
  children,
}: {
  label: React.ReactNode;
  hint?: React.ReactNode;
  error?: string;
  optional?: boolean;
  /** Sits inside the right edge of the control, such as a reveal button. */
  trailing?: React.ReactNode;
  className?: string;
  children: React.ReactElement;
}) {
  const id = React.useId();
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`]
    .filter(Boolean)
    .join(" ");

  return (
    <div data-slot="field" className={cn("grid gap-2", className)}>
      <Label htmlFor={id}>
        {label}
        {optional && (
          <span className="text-muted-foreground font-normal">Optional</span>
        )}
      </Label>
      <div className="relative">
        <Slot
          id={id}
          aria-describedby={describedBy || undefined}
          aria-invalid={error ? true : undefined}
        >
          {children}
        </Slot>
        {trailing && (
          <div className="absolute inset-y-0 right-1 flex items-center">
            {trailing}
          </div>
        )}
      </div>
      {hint && (
        <p id={`${id}-hint`} className="text-muted-foreground text-[13px]">
          {hint}
        </p>
      )}
      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          className="text-destructive text-[13px]"
        >
          {error}
        </p>
      )}
    </div>
  );
}
