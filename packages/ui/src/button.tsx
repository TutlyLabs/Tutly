import type { VariantProps } from "class-variance-authority";
import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";

import { cn } from "@tutly/utils";

const buttonVariants = cva(
  "focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-(--control-radius) text-(length:--control-text) leading-(--control-leading) font-(--control-weight) whitespace-nowrap transition-all outline-none focus-visible:ring-[3px] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-(--control-disabled) [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-(--control-shadow) hover:bg-(--action-hover)",
        destructive:
          "focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40 bg-(--destructive-fill) text-white shadow-(--control-shadow) hover:bg-(--destructive-hover) dark:bg-(--destructive-fill)",
        outline:
          "hover:text-accent-foreground border border-(--outline-line) bg-(--outline-bg) shadow-(--control-shadow) hover:bg-(--outline-hover) dark:border-(--outline-line) dark:bg-(--outline-bg) dark:hover:bg-(--outline-hover)",
        secondary:
          "bg-secondary text-secondary-foreground shadow-(--control-shadow) hover:bg-(--quiet-hover)",
        ghost:
          "hover:text-accent-foreground hover:bg-(--ghost-hover) dark:hover:bg-(--ghost-hover)",
        link: "text-primary underline-offset-4 hover:underline",
        "on-dark": "bg-white text-[#17181c] hover:bg-white/90",
      },
      size: {
        default:
          "h-(--control-h) px-(--control-px) py-2 has-[>svg]:px-(--control-px-icon)",
        sm: "h-(--control-h-sm) gap-1.5 rounded-(--control-radius) px-(--control-px-sm) has-[>svg]:px-(--control-px-sm-icon)",
        lg: "h-(--control-h-lg) rounded-(--control-radius) px-(--control-px-lg) text-(length:--control-text-lg) has-[>svg]:px-(--control-px-lg-icon)",
        icon: "size-(--control-h)",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot : "button";

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
