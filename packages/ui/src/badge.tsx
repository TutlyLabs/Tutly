import type { VariantProps } from "class-variance-authority";
import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";

import { cn } from "@tutly/utils";

const badgeVariants = cva(
  "focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-(--badge-radius) border border-(--badge-line) px-(--badge-px) py-0.5 text-(length:--badge-text) leading-(--badge-leading) font-(--badge-weight) whitespace-nowrap transition-[color,box-shadow] focus-visible:ring-[3px] [&>svg]:pointer-events-none [&>svg]:size-3",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-(--badge-bg) text-(--badge-ink) [a&]:hover:bg-(--badge-hover)",
        secondary:
          "bg-secondary text-secondary-foreground [a&]:hover:bg-secondary/90 border-transparent",
        destructive:
          "focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40 border-transparent bg-(--badge-danger-bg) text-(--badge-danger-ink) dark:bg-(--badge-danger-bg) [a&]:hover:bg-(--badge-danger-hover)",
        outline:
          "text-foreground [a&]:hover:bg-accent [a&]:hover:text-accent-foreground bg-(--badge-outline)",
        success: "bg-secondary text-success border-transparent",
        live: "bg-live border-transparent text-white",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function Badge({
  className,
  variant,
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "span";

  return (
    <Comp
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
