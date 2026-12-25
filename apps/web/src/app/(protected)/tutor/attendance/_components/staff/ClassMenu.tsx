"use client";

import { useRef, useState } from "react";
import { EllipsisVertical } from "lucide-react";
import { toast } from "sonner";

import { Stepper } from "@tutly/ui/stepper";
import { api, type RouterOutputs } from "@/trpc/react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@tutly/ui/alert-dialog";
import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { classTitle } from "@tutly/utils/titles";

import { PRESENT_FROM } from "../reports/types";
import { FileInput } from "./DropReports";

type Head = RouterOutputs["attendances"]["classHead"];

export function ClassMenu({
  head,
  onFiles,
}: {
  head: Head;
  onFiles: (files: File[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState<"minutes" | "delete" | null>(null);
  const close = () => setOpen(null);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="secondary"
            size="icon"
            aria-label="Change attendance"
          >
            <EllipsisVertical />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setOpen("minutes")}>
            Present from
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => input.current?.click()}>
            Add another report
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => setOpen("delete")}
          >
            Delete attendance
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <FileInput ref={input} multiple onFiles={onFiles} />
      <Dialog open={open === "minutes"} onOpenChange={close}>
        <DialogContent className="sm:max-w-md">
          <PresentFrom head={head} onDone={close} />
        </DialogContent>
      </Dialog>
      <AlertDialog open={open === "delete"} onOpenChange={close}>
        <DeleteAttendance head={head} onDone={close} />
      </AlertDialog>
    </>
  );
}

function PresentFrom({ head, onDone }: { head: Head; onDone: () => void }) {
  const now = head.report?.presentFrom ?? PRESENT_FROM.usual;
  const [minutes, setMinutes] = useState(now);
  const utils = api.useUtils();
  const save = api.attendances.setPresentFrom.useMutation({
    onSuccess: ({ present }) => {
      toast.success(`${present} present, from ${minutes} minutes`);
      onDone();
    },
    onSettled: () => utils.attendances.invalidate(),
  });
  return (
    <>
      <DialogHeader>
        <DialogTitle>Present from</DialogTitle>
        <DialogDescription>
          Who stayed for less counts as left early. Students you marked by hand
          stay as they are.
        </DialogDescription>
      </DialogHeader>
      <div className="flex justify-center py-3">
        <Stepper
          label="Present from"
          unit="min"
          value={minutes}
          min={PRESENT_FROM.min}
          max={PRESENT_FROM.max}
          step={PRESENT_FROM.step}
          onChange={setMinutes}
        />
      </div>
      <DialogFooter>
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button
          disabled={save.isPending || minutes === now}
          onClick={() =>
            save.mutate({ classId: head.id, presentFrom: minutes })
          }
        >
          {save.isPending ? "Saving…" : "Save"}
        </Button>
      </DialogFooter>
    </>
  );
}

function DeleteAttendance({
  head,
  onDone,
}: {
  head: Head;
  onDone: () => void;
}) {
  const utils = api.useUtils();
  const remove = api.attendances.deleteClassAttendance.useMutation({
    onSuccess: () => {
      toast.success("Attendance deleted");
      onDone();
    },
    onSettled: () =>
      Promise.all([
        utils.attendances.invalidate(),
        utils.menu.staff.invalidate(),
      ]),
  });
  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>
          Delete the attendance of {classTitle(head.title)}?
        </AlertDialogTitle>
        <AlertDialogDescription>
          The report, the names you placed in it and the students you marked by
          hand are gone. You can add the report again.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Cancel</AlertDialogCancel>
        <AlertDialogAction
          disabled={remove.isPending}
          onClick={(event) => {
            event.preventDefault();
            remove.mutate({ classId: head.id });
          }}
        >
          {remove.isPending ? "Deleting…" : "Delete"}
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}
