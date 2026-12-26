import { toast } from "sonner";

import { useRefresh } from "@/hooks/use-refresh";
import { hasName } from "@/lib/class-names";
import { plural } from "@/lib/plural";
import { capital, dayName } from "@/lib/when";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { Facts } from "@tutly/ui/panel";
import { Skeleton } from "@tutly/ui/skeleton";

import type { StaffClass } from "./StaffWeeks";

/** Shows what goes with a class before it is deleted. */
export function DeleteClassDialog({
  item,
  onClose,
}: {
  /** Closed without one. */
  item: StaffClass | undefined;
  onClose: () => void;
}) {
  return (
    <Dialog open={!!item} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        {item && <Question item={item} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function Question({
  item,
  onClose,
}: {
  item: StaffClass;
  onClose: () => void;
}) {
  const refresh = useRefresh();
  const { data } = api.classes.getClassDeletionInfo.useQuery({
    classId: item.id,
  });
  const remove = api.classes.deleteClass.useMutation({
    onSuccess: () => {
      toast.success("Class deleted");
      refresh();
      onClose();
    },
    onError: () => toast.error("Could not delete the class. Try again."),
  });
  const short = item.number === null ? "this class" : `class ${item.number}`;
  const facts = data && [
    data.totalSubmissions > 0 && {
      name: "Work handed in",
      value: data.totalSubmissions,
    },
    data.attachmentsCount > 0 && {
      name: "Assignments and files",
      value: data.attachmentsCount,
    },
    item.hasRecording && {
      name: "Recording",
      value: capital(dayName(item.heldAt)),
    },
    data.attendanceCount > 0 && {
      name: "Attendance",
      value: plural(data.attendanceCount, "student"),
    },
    data.notesCount > 0 && {
      name: "Notes of students",
      value: data.notesCount,
    },
  ];
  const known = facts ? facts.filter((fact) => fact !== false) : [];
  return (
    <>
      <DialogHeader>
        <DialogTitle>Delete {short}?</DialogTitle>
        <DialogDescription>
          {hasName(item.title)
            ? `${item.title}, ${dayName(item.heldAt)}. `
            : `${capital(dayName(item.heldAt))}. `}
          {facts && known.length === 0
            ? "Nothing else goes with it. This cannot be taken back."
            : "This goes with it and cannot be taken back."}
        </DialogDescription>
      </DialogHeader>
      {facts ? (
        <Facts items={known} />
      ) : (
        <Skeleton className="h-24 rounded-xl" />
      )}
      <div className="flex gap-2 max-sm:*:flex-1">
        <Button
          disabled={!data || remove.isPending}
          onClick={() => remove.mutate({ classId: item.id })}
        >
          Delete {short}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Keep it
        </Button>
      </div>
    </>
  );
}
