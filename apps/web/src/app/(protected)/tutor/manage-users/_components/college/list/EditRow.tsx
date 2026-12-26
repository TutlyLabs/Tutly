"use client";

import { useId, useState } from "react";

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

import type { ListRow } from "./read-list";

const FIELDS = [
  { name: "username", label: "Roll number" },
  { name: "name", label: "Name" },
  { name: "email", label: "Email" },
] as const;

/** Puts one row of the list right, without going back to the sheet. */
export function EditRow({
  row,
  problem,
  onSave,
  onClose,
}: {
  row: ListRow;
  problem: string;
  onSave: (row: ListRow) => void;
  onClose: () => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState(row);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Row {row.row}</DialogTitle>
          <DialogDescription>{problem}</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            onSave(draft);
          }}
        >
          {FIELDS.map(({ name, label }) => (
            <div key={name}>
              <Label htmlFor={`${id}-${name}`}>{label}</Label>
              <Input
                id={`${id}-${name}`}
                value={draft[name]}
                autoComplete="off"
                onChange={(event) =>
                  setDraft({ ...draft, [name]: event.currentTarget.value })
                }
                className="mt-2"
              />
            </div>
          ))}
          <div className="flex gap-2 max-sm:*:flex-1">
            <Button type="submit">Save</Button>
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
