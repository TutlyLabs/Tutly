import type { RouterOutputs } from "@/trpc/react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { Facts } from "@tutly/ui/panel";

import { wayText } from "./words";

type Ways = RouterOutputs["engagement"]["points"]["ways"];

export function HowPointsWork({
  ways,
  codes,
  onClose,
}: {
  ways: Ways;
  codes: boolean;
  onClose: () => void;
}) {
  const handIns = ways.find((way) => way.kind === "ASSIGNMENT_SUBMITTED");
  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>How points work</DialogTitle>
          <DialogDescription>
            Everyone starts again at zero on Monday. Top places move up. Nobody
            moves down.
          </DialogDescription>
        </DialogHeader>
        <Facts items={ways.map((way) => wayText(way, codes))} />
        <ul className="text-muted-foreground text-small list-disc space-y-1.5 pl-4.5">
          {handIns?.perDay && (
            <li>The first {handIns.perDay} assignments of a day count.</li>
          )}
          <li>
            {codes ? "Notes and code" : "Notes"} count once a day, on five days
            a week.
          </li>
          <li>Points never change your marks.</li>
        </ul>
      </DialogContent>
    </Dialog>
  );
}
