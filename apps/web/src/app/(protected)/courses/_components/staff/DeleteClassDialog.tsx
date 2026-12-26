import { useRef } from "react";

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
import { toast } from "@tutly/ui/toast";

import type { StaffClass } from "./StaffWeeks";

/** Shows what goes with a class before it is deleted. */
export function DeleteClassDialog({
  item,
  onDeleted,
  onClose,
}: {
  /** Closed without one. */
  item: StaffClass | undefined;
  /** Where to go from the page of the class. */
  onDeleted?: () => void;
  onClose: () => void;
}) {
  const keep = useRef<HTMLButtonElement>(null);
  return (
    <Dialog open={!!item} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="sm:max-w-md"
        // Opened from a menu, the first button would get the focus.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          keep.current?.focus();
        }}
      >
        {item && (
          <Question
            item={item}
            keep={keep}
            onDeleted={onDeleted}
            onClose={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function Question({
  item,
  keep,
  onDeleted,
  onClose,
}: {
  item: StaffClass;
  keep: React.Ref<HTMLButtonElement>;
  onDeleted?: () => void;
  onClose: () => void;
}) {
  const refresh = useRefresh();
  const utils = api.useUtils();
  const { data } = api.classes.getClassDeletionInfo.useQuery({
    classId: item.id,
  });
  const remove = api.classes.deleteClass.useMutation({
    onSuccess: () => {
      toast.deleted("class");
      if (onDeleted) {
        // The rest of this page belongs to the class that is gone.
        void utils.staffCourses.invalidate();
        void utils.home.invalidate();
        onDeleted();
        return;
      }
      refresh();
      onClose();
    },
    onError: () => toast.failed("delete the class"),
  });
  const short = item.number === null ? "this class" : `class ${item.number}`;
  const facts = data && [
    item.hasRecording && {
      name: "Recording",
      value: capital(dayName(item.heldAt)),
    },
    data.attendanceCount > 0 && {
      name: "Attendance",
      value: plural(data.attendanceCount, "student"),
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
      {!!data?.attachmentsCount && (
        <p className="text-muted-foreground text-[0.90625rem]">
          {data.totalSubmissions > 0
            ? "Its assignments stay in the course, with the work students handed in."
            : "Its assignments and files stay in the course, without a class."}
        </p>
      )}
      <div className="flex gap-2 max-sm:*:flex-1">
        <Button
          disabled={!data || remove.isPending}
          onClick={() => remove.mutate({ classId: item.id })}
        >
          Delete {short}
        </Button>
        <Button ref={keep} variant="secondary" onClick={onClose}>
          Keep it
        </Button>
      </div>
    </>
  );
}
