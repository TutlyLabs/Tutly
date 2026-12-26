"use client";

import { useId, useState } from "react";

import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { Input } from "@tutly/ui/input";
import { Label } from "@tutly/ui/label";
import { toast } from "@tutly/ui/toast";
import { dayKeyOf } from "@tutly/utils/engagement";

import type { Holiday } from "./items";

/** Adds a holiday for the whole college, or changes one. */
export function HolidayDialog({
  editing,
  onClose,
}: {
  editing: Holiday | "new" | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={editing !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        {editing && (
          <HolidayForm
            holiday={editing === "new" ? null : editing}
            onDone={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function HolidayForm({
  holiday,
  onDone,
}: {
  holiday: Holiday | null;
  onDone: () => void;
}) {
  const id = useId();
  const utils = api.useUtils();
  const [name, setName] = useState(holiday?.title ?? "");
  const [note, setNote] = useState(holiday?.note ?? "");
  const [first, setFirst] = useState(holiday ? dayKeyOf(holiday.start) : "");
  const [last, setLast] = useState(holiday ? dayKeyOf(holiday.end) : "");
  const [isDeleting, setDeleting] = useState(false);

  const onSettled = () => {
    void utils.schedule.invalidate();
    void utils.college.holidays.invalidate();
    void utils.menu.invalidate();
  };
  const saved = {
    onSettled,
    onSuccess: () => {
      toast.saved("holiday");
      onDone();
    },
    onError: (error: unknown) => toast.failed("save the holiday", error),
  };
  const add = api.holidays.addHoliday.useMutation(saved);
  const edit = api.holidays.editHolidays.useMutation(saved);
  const remove = api.holidays.deleteHoliday.useMutation({
    onSettled,
    onSuccess: () => {
      toast.deleted("holiday");
      onDone();
    },
    onError: (error) => toast.failed("delete the holiday", error),
  });
  const isBusy = add.isPending || edit.isPending || remove.isPending;

  if (holiday && isDeleting) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>Delete {holiday.title}?</DialogTitle>
          <DialogDescription>
            It disappears from the schedule of everybody.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="secondary" onClick={() => setDeleting(false)}>
            Keep it
          </Button>
          <Button
            variant="destructive"
            disabled={isBusy}
            onClick={() => remove.mutate({ id: holiday.id })}
          >
            Delete
          </Button>
        </DialogFooter>
      </>
    );
  }

  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();
        const values = {
          reason: name.trim(),
          description: note.trim(),
          startDate: first,
          endDate: last || first,
        };
        if (!values.reason || !first || isBusy) return;
        if (holiday) edit.mutate({ id: holiday.id, ...values });
        else add.mutate(values);
      }}
    >
      <DialogHeader>
        <DialogTitle>{holiday ? "Edit holiday" : "New holiday"}</DialogTitle>
        <DialogDescription>
          {holiday?.courseId
            ? "Students of this course see it."
            : "Everybody in the college sees it."}
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-name`}>Name</Label>
          <Input
            id={`${id}-name`}
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            maxLength={120}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor={`${id}-first`}>First day</Label>
            <Input
              id={`${id}-first`}
              type="date"
              value={first}
              onChange={(event) => {
                const day = event.target.value;
                setFirst(day);
                if (last && last < day) setLast(day);
              }}
              required
            />
          </div>
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor={`${id}-last`}>Last day</Label>
            <Input
              id={`${id}-last`}
              type="date"
              value={last || first}
              min={first}
              onChange={(event) => setLast(event.target.value)}
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-note`}>Note, if one is needed</Label>
          <Input
            id={`${id}-note`}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={300}
          />
        </div>
      </div>
      <DialogFooter>
        {holiday && (
          <Button
            type="button"
            variant="ghost"
            className="text-danger sm:mr-auto"
            disabled={isBusy}
            onClick={() => setDeleting(true)}
          >
            Delete
          </Button>
        )}
        <Button type="submit" disabled={isBusy}>
          Save
        </Button>
      </DialogFooter>
    </form>
  );
}
