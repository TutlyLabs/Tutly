"use client";

import dynamic from "next/dynamic";

import { api } from "@/trpc/react";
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

/** Adds an assignment to one class, without leaving the page. */
export function NewWorkDialog({
  item,
  classes,
  place,
  onClose,
}: {
  /** Closed without one. */
  item: TaughtClass | undefined;
  classes: TaughtClass[];
  /** Its batch or course, for those who teach more than one. */
  place: string | undefined;
  onClose: () => void;
}) {
  const utils = api.useUtils();
  return (
    <Dialog open={!!item} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>New assignment{place && ` in ${place}`}</DialogTitle>
        </DialogHeader>
        {item && (
          <NewAttachmentPage
            courseId={item.courseId}
            classId={item.id}
            classes={classes
              .filter(({ courseId }) => courseId === item.courseId)
              .map(({ id, title }) => ({ id, title: classTitle(title) }))}
            onCancel={onClose}
            onComplete={() => {
              onClose();
              void utils.home.teaching.invalidate();
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
