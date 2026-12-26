"use client";

import dynamic from "next/dynamic";

import { useRefresh } from "@/hooks/use-refresh";
import type { RouterOutputs } from "@/trpc/react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { classTitle } from "@tutly/utils/titles";

import type { TaughtClass } from "./RecentClasses";

const NewAttachmentPage = dynamic(
  () => import("../../../courses/class/_components/NewAssignments"),
);

type Attachment =
  RouterOutputs["classes"]["getClassDetails"]["attachments"][number];

/** Adds an assignment to one class, without leaving the page, or changes one. */
export function NewWorkDialog({
  item,
  classes,
  place,
  existing,
  onClose,
}: {
  /** Closed without one. */
  item: TaughtClass | undefined;
  classes: TaughtClass[];
  /** Its batch or course, for those who teach more than one. */
  place?: string;
  /** The one to change. */
  existing?: Attachment;
  onClose: () => void;
}) {
  const refresh = useRefresh();
  return (
    <Dialog open={!!item} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>
            {existing
              ? `Edit ${existing.title}`
              : `New assignment${place ? ` in ${place}` : ""}`}
          </DialogTitle>
        </DialogHeader>
        {item && (
          <NewAttachmentPage
            courseId={item.courseId}
            classId={item.id}
            classes={classes
              .filter(({ courseId }) => courseId === item.courseId)
              .map(({ id, title }) => ({ id, title: classTitle(title) }))}
            isEditing={!!existing}
            attachment={existing}
            onCancel={onClose}
            onComplete={() => {
              onClose();
              refresh();
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
