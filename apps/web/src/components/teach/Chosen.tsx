import { useState } from "react";

import { useIsMobile } from "@tutly/hooks";
import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { Panel } from "@tutly/ui/panel";

/** For the parent: the list first, then `Chosen`. */
export const CHOSEN_GRID =
  "gap-x-10 md:grid md:grid-cols-[minmax(0,1fr)_17rem] lg:grid-cols-[minmax(0,1fr)_19.5rem]";

/**
 * What to do with the ticked rows of a list. It stays in view beside the list.
 * On a phone it is one line above the tabs, which opens the rest.
 */
export function Chosen({
  count,
  nothing,
  action,
  children,
}: {
  count: number;
  /** The title while nothing is ticked: "Choose classes". */
  nothing: string;
  /** One or two words for the line: "Move". */
  action: string;
  /** The choices and the button that does it. */
  children: React.ReactNode;
}) {
  const isPhone = useIsMobile();
  const [isOpen, setOpen] = useState(false);
  const title = `${count} chosen`;
  if (!isPhone) {
    return (
      <Panel
        title={count > 0 ? title : nothing}
        className="sticky top-0 self-start"
      >
        {children}
      </Panel>
    );
  }
  if (count === 0) return null;
  return (
    <>
      {/* As high as the line, so that it covers no row at the end. */}
      <div aria-hidden className="h-14" />
      <div className="bg-background border-line fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+4rem)] z-30 flex h-15 items-center justify-between gap-4 border-t px-4">
        <p role="status" className="font-semibold">
          {title}
        </p>
        <Button onClick={() => setOpen(true)}>{action}</Button>
      </div>
      <Dialog open={isOpen} onOpenChange={setOpen}>
        <DialogContent aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
          <div>{children}</div>
        </DialogContent>
      </Dialog>
    </>
  );
}
