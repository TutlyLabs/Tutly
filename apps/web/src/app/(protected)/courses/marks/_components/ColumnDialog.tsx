import { useState } from "react";
import { useRouter } from "next/navigation";

import { plural } from "@/lib/plural";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { Input } from "@tutly/ui/input";
import { Label } from "@tutly/ui/label";
import { toast } from "@tutly/ui/toast";

import type { Column } from "./book";
import { marksHref } from "./hrefs";

/** Name, maximum and date of a column: a new one, or one that is there. */
export function ColumnDialog({
  courseId,
  column,
  marks = 0,
  onClose,
}: {
  courseId: string;
  column?: Column;
  /** How many go with it when it is deleted. */
  marks?: number;
  onClose: () => void;
}) {
  const [isDeleting, setDeleting] = useState(false);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        {column && isDeleting ? (
          <Question
            courseId={courseId}
            column={column}
            marks={marks}
            onClose={onClose}
          />
        ) : (
          <Fields
            courseId={courseId}
            column={column}
            onClose={onClose}
            onDelete={() => setDeleting(true)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function Fields({
  courseId,
  column,
  onClose,
  onDelete,
}: {
  courseId: string;
  column: Column | undefined;
  onClose: () => void;
  onDelete: () => void;
}) {
  const router = useRouter();
  const utils = api.useUtils();
  const save = api.marks.saveColumn.useMutation({
    onSuccess: async ({ id }) => {
      await utils.marks.book.invalidate({ courseId });
      onClose();
      if (!column) router.push(marksHref(courseId, id));
    },
    onError: () => undefined,
  });
  const status = save.error?.data?.httpStatus ?? 500;
  return (
    <>
      <DialogHeader>
        <DialogTitle className="pr-8">
          {column?.name ?? "New column"}
        </DialogTitle>
        <DialogDescription>
          {column
            ? "The marks in it stay as they are."
            : "For one exam. Then you type the marks, or paste them from Excel."}
        </DialogDescription>
      </DialogHeader>
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const textOf = (name: string) => String(form.get(name) ?? "").trim();
          save.mutate({
            courseId,
            id: column?.id,
            name: textOf("name"),
            outOf: Number(textOf("outOf")),
            date: textOf("date") || null,
            isOpen: column?.isOpen ?? false,
          });
        }}
      >
        <div className="grid gap-2">
          <Label htmlFor="column-name">Name</Label>
          <Input
            id="column-name"
            name="name"
            required
            autoFocus
            autoComplete="off"
            maxLength={60}
            placeholder="Mid-term 1"
            defaultValue={column?.name}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-2">
            <Label htmlFor="column-out-of">Out of</Label>
            <Input
              id="column-out-of"
              name="outOf"
              type="number"
              inputMode="decimal"
              required
              min={1}
              max={1000}
              step="any"
              placeholder="30"
              defaultValue={column?.outOf}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="column-date">
              Date{" "}
              <span className="text-muted-foreground font-normal">
                if there is one
              </span>
            </Label>
            <Input
              id="column-date"
              name="date"
              type="date"
              defaultValue={column?.date ?? undefined}
            />
          </div>
        </div>
        {save.isError && (
          <p role="alert" className="text-danger text-[0.90625rem]">
            {status < 500
              ? `${save.error.message}.`
              : "That did not work. Try again."}
          </p>
        )}
        <div className="flex items-center gap-2 max-sm:*:flex-1">
          <Button type="submit" disabled={save.isPending}>
            {column ? "Save" : "Add"}
          </Button>
          {column && (
            <Button type="button" variant="secondary" onClick={onDelete}>
              Delete
            </Button>
          )}
        </div>
      </form>
    </>
  );
}

function Question({
  courseId,
  column: { id, name },
  marks,
  onClose,
}: {
  courseId: string;
  column: Column;
  marks: number;
  onClose: () => void;
}) {
  const router = useRouter();
  const utils = api.useUtils();
  const remove = api.marks.deleteColumn.useMutation({
    onSuccess: () => {
      toast.deleted(name);
      // The page of the column would find nothing to show.
      router.replace(marksHref(courseId));
      void utils.marks.book.invalidate({ courseId });
    },
    onError: (error) => toast.failed(`delete ${name}`, error),
  });
  return (
    <>
      <DialogHeader>
        <DialogTitle className="pr-8">Delete {name}?</DialogTitle>
        <DialogDescription>
          {marks === 0
            ? "There is no mark in it."
            : `${plural(marks, "mark")} in it ${marks === 1 ? "goes" : "go"} too. This cannot be taken back.`}
        </DialogDescription>
      </DialogHeader>
      <div className="flex gap-2 max-sm:*:flex-1">
        <Button
          disabled={remove.isPending || remove.isSuccess}
          onClick={() => remove.mutate({ courseId, columnId: id })}
        >
          Delete it
        </Button>
        <Button data-first-focus variant="secondary" onClick={onClose}>
          Keep it
        </Button>
      </div>
    </>
  );
}
