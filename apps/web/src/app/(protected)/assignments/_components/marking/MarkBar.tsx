"use client";

import { useState } from "react";
import { ChevronUp } from "lucide-react";

import { Button } from "@tutly/ui/button";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@tutly/ui/sheet";

import { MarkPanel, markWords, type MarkPanelProps } from "./MarkPanel";

/** On a phone the mark stays in reach below the work, and opens on a tap. */
export function MarkBar(panel: MarkPanelProps) {
  const { item, draft, canSave, hasNext, onSave } = panel;
  const [isOpen, setOpen] = useState(false);
  const { person } = item;
  return (
    <footer className="border-line bg-background flex shrink-0 items-center gap-2 border-t py-2.5 pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(0.625rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] md:hidden">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={() => setOpen(true)}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left leading-[1.35]"
      >
        <PersonAvatar accountId={person.id} src={person.image} size={40} />
        <span className="min-w-0 flex-1">
          <b className="block truncate text-[0.9375rem] font-semibold">
            {person.name}
          </b>
          <span className="text-muted-foreground flex items-center gap-1 text-[0.84375rem]">
            {draft.score === null ? "No mark yet" : markWords(draft.score)}
            <ChevronUp className="size-4" aria-hidden />
          </span>
        </span>
      </button>
      {canSave ? (
        <Button onClick={onSave} className="h-11 shrink-0">
          {hasNext ? "Save, next student" : "Save"}
        </Button>
      ) : (
        <Button
          variant={item.isMarked ? "secondary" : "default"}
          onClick={() => setOpen(true)}
          className="h-11 shrink-0"
        >
          {item.own === null ? "Give a mark" : "Change it"}
        </Button>
      )}
      <Sheet open={isOpen} onOpenChange={setOpen}>
        <SheetContent
          side="bottom"
          className="rounded-t-dialog max-h-[calc(100dvh-env(safe-area-inset-top)-3.5rem)] gap-0 overflow-y-auto border-0 p-4 pt-5 pb-[max(1.125rem,env(safe-area-inset-bottom))] md:hidden"
          onOpenAutoFocus={(event) => event.preventDefault()}
        >
          <SheetTitle className="sr-only">Mark for {person.name}</SheetTitle>
          <SheetDescription className="sr-only">
            The tests, your mark and a sentence
          </SheetDescription>
          <MarkPanel
            {...panel}
            onSave={() => {
              setOpen(false);
              onSave();
            }}
            onDeleted={() => {
              setOpen(false);
              panel.onDeleted();
            }}
          />
        </SheetContent>
      </Sheet>
    </footer>
  );
}
