"use client";

import { useState } from "react";

import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";

import type { Spot } from "./frame";

const minutesWords = (ms: number) => {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return "less than a minute";
  return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
};

/** The only question before the end: what is empty, and what was for later. */
export function HandInDialog({
  isOpen,
  onClose,
  left,
  spots,
  onOpen,
  onHandIn,
}: {
  isOpen: boolean;
  onClose: () => void;
  left: number;
  spots: Spot[];
  onOpen: (number: number) => void;
  /** Resolves with the questions whose code is not saved, if there are any. */
  onHandIn: () => Promise<number[]>;
}) {
  const [isSaving, setIsSaving] = useState(false);
  const [unsaved, setUnsaved] = useState<number[]>([]);
  const close = () => {
    setUnsaved([]);
    onClose();
  };
  const handIn = async () => {
    setIsSaving(true);
    setUnsaved(await onHandIn());
    setIsSaving(false);
  };
  const rows = [
    { name: "Empty", spots: spots.filter(({ isAnswered }) => !isAnswered) },
    { name: "For later", spots: spots.filter(({ isLater }) => isLater) },
  ].filter((row) => row.spots.length > 0);
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && close()}>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Hand in your test?</DialogTitle>
          <DialogDescription>
            You have {minutesWords(left)} left, and you cannot change anything
            afterwards.
          </DialogDescription>
        </DialogHeader>
        {rows.length > 0 ? (
          <ul className="divide-line divide-y">
            {rows.map(({ name, spots: [first, ...rest] }) => (
              <li key={name} className="flex items-center gap-3 py-3">
                <b className="w-10 text-xl font-[650] tracking-[-0.02em]">
                  {rest.length + 1}
                </b>
                <b className="text-item flex-1">{name}</b>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    close();
                    onOpen(first!.number);
                  }}
                >
                  Go to question {first!.number}
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p>Every question has an answer.</p>
        )}
        {unsaved.length > 0 && (
          <p role="alert">
            Your last change to the code in question {unsaved.join(" and ")} has
            not arrived yet, so nothing was handed in. Open the question with
            internet, then try again.
          </p>
        )}
        <DialogFooter>
          <Button variant="secondary" onClick={close}>
            Go on writing
          </Button>
          <Button disabled={isSaving} onClick={() => void handIn()}>
            {isSaving ? "Saving" : "Hand in"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
