"use client";

import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { cn } from "@tutly/utils";

/** One small form at a time, over the page it changes. */
export function EditDialog({
  title,
  text,
  onClose,
  onSave,
  isSaving,
  className,
  children,
}: {
  title: string;
  text?: string;
  onClose: () => void;
  /** Without it the changes inside are saved one by one. */
  onSave?: () => void;
  isSaving?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const content = (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        {text && <DialogDescription>{text}</DialogDescription>}
      </DialogHeader>
      <div className="mt-5 grid gap-4.5">{children}</div>
      <DialogFooter className="mt-6">
        {onSave ? (
          <>
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? "Saving" : "Save"}
            </Button>
          </>
        ) : (
          <Button type="button" onClick={onClose}>
            Done
          </Button>
        )}
      </DialogFooter>
    </>
  );
  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent
        className={cn("max-h-[92dvh] overflow-y-auto sm:max-w-120", className)}
        {...(!text && { "aria-describedby": undefined })}
      >
        {onSave ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              onSave();
            }}
          >
            {content}
          </form>
        ) : (
          // Without a form of its own: what is inside may bring one.
          <div>{content}</div>
        )}
      </DialogContent>
    </Dialog>
  );
}
