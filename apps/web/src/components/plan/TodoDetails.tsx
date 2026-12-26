"use client";

import { CalendarDays, ChevronUp, Trash2 } from "lucide-react";

import { FocusButton, FocusTime } from "@/components/focus/FocusButton";
import { taskOf } from "@/lib/focus/task";
import type { Entry } from "@/lib/planner/entries";
import type { Todo } from "@/lib/planner/types";
import { Button } from "@tutly/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@tutly/ui/dialog";
import { Sheet, SheetContent, SheetTitle } from "@tutly/ui/sheet";
import { cn } from "@tutly/utils";

import { shareOf } from "./facts";
import { GrowingText } from "./GrowingText";
import { Steps } from "./Steps";
import { Tick } from "./Tick";
import { TodoChips } from "./TodoChips";
import { useKeyboardInset } from "./use-keyboard-inset";
import { usePlanActions } from "./use-plan-actions";

interface DetailsProps {
  entry: Entry;
  todo: Todo;
  onToggle: (entry: Entry) => void;
  onClose: () => void;
}

const ICON_BUTTON =
  "text-muted-foreground hover:text-foreground relative grid size-8.5 shrink-0 cursor-pointer place-items-center rounded-full after:absolute after:-inset-1 [&_svg]:size-4.5";

function useDetails({ entry, todo, onToggle, onClose }: DetailsProps) {
  const { set, remove } = usePlanActions();
  const { doneAt } = entry;
  return {
    tick: (
      <Tick
        isOn={doneAt !== null}
        share={shareOf(entry, new Date())}
        label={todo.title}
        onChange={() => {
          onToggle(entry);
          if (!doneAt) onClose();
        }}
      />
    ),
    title: (className: string) => (
      <GrowingText
        value={todo.title}
        aria-label="Name"
        maxLength={300}
        enterKeyHint="done"
        // A name is one line, however long.
        onText={(text) => set(todo.id, { title: text.replace(/\n/g, " ") })}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          event.currentTarget.blur();
        }}
        className={className}
      />
    ),
    note: (className: string) => (
      <GrowingText
        value={todo.note}
        aria-label="Note"
        placeholder="Add a note"
        maxLength={10_000}
        onText={(note) => set(todo.id, { note })}
        className={cn("text-muted-foreground", className)}
      />
    ),
    remove: () => {
      onClose();
      remove(entry);
    },
  };
}

function Body(props: DetailsProps & { closeIcon?: boolean }) {
  const { entry, todo, onClose, closeIcon } = props;
  const parts = useDetails(props);
  return (
    <>
      <div className="flex items-start gap-3.5">
        {parts.tick}
        {parts.title("text-item flex-1 py-2.25")}
        <span className={cn("flex gap-1 pt-0.75", !closeIcon && "mr-8")}>
          <button
            type="button"
            aria-label="Delete"
            onClick={parts.remove}
            className={ICON_BUTTON}
          >
            <Trash2 />
          </button>
          {closeIcon && (
            <button
              type="button"
              aria-label="Close"
              onClick={onClose}
              className={ICON_BUTTON}
            >
              <ChevronUp />
            </button>
          )}
        </span>
      </div>
      <div className="pt-1.5 pl-13.5">
        <Steps entry={entry} />
        {parts.note("mt-2.5 text-[0.90625rem] leading-normal")}
        <div className="mt-3.5 mb-0.5 flex flex-wrap gap-2">
          <TodoChips entry={entry} todo={todo} onMoved={onClose} />
          {!entry.doneAt && (
            <span className="ml-auto flex items-center gap-3">
              <FocusTime forId={todo.id} />
              <FocusButton
                task={taskOf(entry, todo.title)}
                minutes={todo.minutes}
                size="sm"
                variant="secondary"
              />
            </span>
          )}
        </div>
      </div>
    </>
  );
}

/** One todo, open in its place in the list. */
export function OpenTodo(props: DetailsProps) {
  return (
    <li
      data-slot="panel"
      className="bg-panel rounded-box relative z-1 -mx-4 my-1 border-0! px-4 py-3.5"
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.defaultPrevented) props.onClose();
      }}
    >
      <Body {...props} closeIcon />
    </li>
  );
}

/** Over the week, where a column is too narrow for it. */
export function TodoDialog(props: DetailsProps) {
  return (
    <Dialog open onOpenChange={props.onClose}>
      <DialogContent
        aria-describedby={undefined}
        onOpenAutoFocus={(event) => event.preventDefault()}
        className="block p-5 sm:max-w-xl"
      >
        <DialogTitle className="sr-only">{props.todo.title}</DialogTitle>
        <Body {...props} />
      </DialogContent>
    </Dialog>
  );
}

/** The same from the bottom of a phone. */
export function TodoSheet({
  onMove,
  ...props
}: DetailsProps & { onMove: () => void }) {
  const { entry, todo, onClose } = props;
  const parts = useDetails(props);
  const inset = useKeyboardInset();
  return (
    <Sheet open onOpenChange={onClose}>
      <SheetContent
        side="bottom"
        aria-describedby={undefined}
        style={{ bottom: inset }}
        // Reading comes first, so the keyboard stays away.
        onOpenAutoFocus={(event) => event.preventDefault()}
        className="rounded-t-dialog max-h-[85dvh] gap-0 overflow-y-auto border-0 px-4 pt-4.5 pb-[max(1.125rem,env(safe-area-inset-bottom))]"
      >
        <SheetTitle className="sr-only">{todo.title}</SheetTitle>
        <div className="-ml-1.75 flex items-start gap-1.5 pr-18">
          {parts.tick}
          {parts.title(
            "py-1.5 text-[1.375rem] leading-[1.2] font-[650] tracking-[-0.03em]",
          )}
        </div>
        <button
          type="button"
          aria-label="Delete"
          onClick={parts.remove}
          className={cn(ICON_BUTTON, "absolute top-3.25 right-12.5")}
        >
          <Trash2 />
        </button>
        <Steps entry={entry} className="mt-2.5 pl-0.75" />
        {parts.note("mt-3 mb-4 pl-0.75 text-base")}
        <div className="-mx-4 flex [scrollbar-width:none] gap-2 overflow-x-auto px-4">
          <TodoChips entry={entry} todo={todo} onMoved={onClose} />
        </div>
        {!entry.doneAt && (
          <div className="mt-5 flex gap-2 *:h-12 *:flex-1">
            <Button variant="secondary" onClick={onMove}>
              <CalendarDays />
              Move
            </Button>
            <FocusButton
              task={taskOf(entry, todo.title)}
              minutes={todo.minutes}
              onStart={onClose}
            />
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
