"use client";

import { useId, useState } from "react";

import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { Input } from "@tutly/ui/input";
import { Label } from "@tutly/ui/label";

import type { Part } from "./test-form";
import { MarksField } from "./MarksField";

const Note = ({ children }: { children: React.ReactNode }) => (
  <p className="text-muted-foreground text-small mt-1.5">{children}</p>
);

/** The name of a part, the marks, and how many of its questions each one gets. */
export function PartDialog({
  part,
  onClose,
  onSave,
}: {
  part: Part;
  onClose: () => void;
  onSave: (part: Part) => void;
}) {
  const id = useId();
  const { items } = part;
  const marks = new Set(items.map(({ points }) => points));
  const same = marks.size === 1 ? [...marks][0]! : null;
  const [title, setTitle] = useState(part.title ?? "");
  const [points, setPoints] = useState<number | null>(same);
  const [pick, setPick] = useState(part.pick ? String(part.pick) : "");
  const [wrong, setWrong] = useState<number | null>(part.wrong ?? null);

  const number = pick.trim() ? Number(pick) : null;
  const isPickWrong =
    number !== null &&
    !(Number.isInteger(number) && number >= 1 && number <= items.length);
  const picks = number !== null && !isPickWrong && number < items.length;
  const needsMarks = picks && points === null;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>This part</DialogTitle>
        </DialogHeader>
        <form
          id={id}
          onSubmit={(event) => {
            event.preventDefault();
            if (isPickWrong || needsMarks) return;
            onSave({
              ...part,
              title: title.trim() || undefined,
              pick: picks ? number : undefined,
              wrong: wrong ? wrong : undefined,
              items:
                points === null
                  ? items
                  : items.map((item) => ({ ...item, points })),
            });
          }}
          className="grid gap-5"
        >
          <div>
            <Label htmlFor={`${id}-title`}>Name</Label>
            <Input
              id={`${id}-title`}
              value={title}
              maxLength={120}
              autoComplete="off"
              placeholder="Short questions"
              onChange={(event) => setTitle(event.currentTarget.value)}
              className="mt-2"
            />
          </div>
          {items.length > 0 && (
            <>
              <div>
                <Label htmlFor={`${id}-points`}>Marks for each question</Label>
                <MarksField
                  id={`${id}-points`}
                  value={points}
                  placeholder="Different for each"
                  onChange={setPoints}
                  className="mt-2"
                />
                {needsMarks && (
                  <Note>
                    Picked at random, all questions need the same marks.
                  </Note>
                )}
              </div>
              <div>
                <Label htmlFor={`${id}-pick`}>
                  How many of the {items.length} each student gets
                </Label>
                <Input
                  id={`${id}-pick`}
                  inputMode="numeric"
                  autoComplete="off"
                  value={pick}
                  placeholder="All"
                  aria-invalid={isPickWrong || undefined}
                  onChange={(event) => setPick(event.currentTarget.value)}
                  className="mt-2"
                />
                <Note>
                  {isPickWrong
                    ? `Write a number from 1 to ${items.length}, or leave it empty.`
                    : "Fewer than all: every student gets others, picked at random."}
                </Note>
              </div>
              <div>
                <Label htmlFor={`${id}-wrong`}>A wrong choice costs</Label>
                <MarksField
                  id={`${id}-wrong`}
                  value={wrong}
                  placeholder="Nothing"
                  onChange={setWrong}
                  className="mt-2"
                />
              </div>
            </>
          )}
        </form>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={id} disabled={isPickWrong || needsMarks}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
