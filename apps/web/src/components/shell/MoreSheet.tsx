"use client";

import Link from "next/link";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@tutly/ui/sheet";
import { cn } from "@tutly/utils";

import type { NavGroup } from "@/config/navigation";

export function MoreSheet({
  open,
  onOpenChange,
  groups,
  active,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groups: NavGroup[];
  active: string | undefined;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="max-h-[85dvh] gap-0 rounded-t-3xl pb-[env(safe-area-inset-bottom)]"
      >
        <SheetHeader className="px-5 pt-5 pb-1">
          <SheetTitle className="text-heading">Go to</SheetTitle>
          <SheetDescription className="sr-only">
            Every section of the app
          </SheetDescription>
        </SheetHeader>
        <nav
          aria-label="All sections"
          className="space-y-5 overflow-y-auto px-4 pt-2 pb-6"
        >
          {groups.map((group) => (
            <section key={group.id}>
              {group.title && (
                <h3 className="text-muted-foreground px-1 pb-1.5 text-[13px] font-medium">
                  {group.title}
                </h3>
              )}
              <ul className="grid grid-cols-2 gap-1.5">
                {group.links.map((link) => {
                  const current = link.url === active;
                  return (
                    <li key={link.url}>
                      <Link
                        href={link.url}
                        aria-current={current ? "page" : undefined}
                        onClick={() => onOpenChange(false)}
                        className={cn(
                          "focus-visible:ring-ring flex h-12 items-center gap-2.5 rounded-full px-4 text-sm font-medium outline-none focus-visible:ring-2",
                          current
                            ? "bg-primary text-primary-foreground"
                            : "bg-well",
                        )}
                      >
                        <link.icon className="size-5 shrink-0" />
                        <span className="truncate">{link.title}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </nav>
      </SheetContent>
    </Sheet>
  );
}
