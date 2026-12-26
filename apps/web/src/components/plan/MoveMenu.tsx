"use client";

import { useState } from "react";

import { useNow } from "@/lib/planner/PlannerProvider";
import type { Entry } from "@/lib/planner/entries";
import { dayOf } from "@/lib/planner/entries";
import { Popover, PopoverContent, PopoverTrigger } from "@tutly/ui/popover";
import { Sheet, SheetContent, SheetTitle } from "@tutly/ui/sheet";
import { dayKeyOf } from "@tutly/utils/engagement";

import { DayChoices } from "./DayChoices";
import { usePlanActions } from "./use-plan-actions";

/** Another day for one entry, next to the button that opens it. */
export function MovePopover({
  entry,
  children,
}: {
  entry: Entry;
  /** The button. */
  children: React.ReactNode;
}) {
  const [isOpen, setOpen] = useState(false);
  const now = useNow();
  const { move } = usePlanActions();
  return (
    <Popover open={isOpen} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent align="end" className="w-76 p-1.5">
        <DayChoices
          value={dayOf(entry, dayKeyOf(now))}
          now={now}
          onChoose={(day) => {
            setOpen(false);
            move([entry], day);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

/** The same from the bottom of a phone. */
export function MoveSheet({
  entry,
  onClose,
}: {
  entry: Entry;
  onClose: () => void;
}) {
  const now = useNow();
  const { move } = usePlanActions();
  return (
    <Sheet open onOpenChange={onClose}>
      <SheetContent
        side="bottom"
        aria-describedby={undefined}
        // The first answer is not chosen yet, so it is not marked.
        onOpenAutoFocus={(event) => event.preventDefault()}
        className="rounded-t-dialog max-h-[85dvh] gap-0 overflow-y-auto border-0 px-4 pt-5 pb-[max(1.125rem,env(safe-area-inset-bottom))]"
      >
        <SheetTitle className="text-title pb-2.5 text-[1.375rem]">
          Move to
        </SheetTitle>
        <div className="-mx-3">
          <div className="px-1">
            <DayChoices
              value={dayOf(entry, dayKeyOf(now))}
              now={now}
              onChoose={(day) => {
                onClose();
                move([entry], day);
              }}
            />
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
