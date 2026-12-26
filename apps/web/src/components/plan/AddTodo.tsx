"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { ArrowUp, Check } from "lucide-react";

import { useNow } from "@/lib/planner/PlannerProvider";
import { Dialog, DialogOverlay, DialogPortal } from "@tutly/ui/dialog";
import { Sheet, SheetContent, SheetTitle } from "@tutly/ui/sheet";
import { toast } from "@tutly/ui/toast";
import { useIsMobile } from "@tutly/hooks";
import type { DayKey } from "@tutly/utils/engagement";
import { dayKeyOf } from "@tutly/utils/engagement";
import * as DialogPrimitive from "@radix-ui/react-dialog";

import { ADD_FIELD, addedWords, AddLine } from "./AddLine";
import { LineChips } from "./LineChips";
import { LineInput } from "./LineInput";
import { useKeyboardInset } from "./use-keyboard-inset";
import { useLine } from "./use-line";
import { usePlanActions } from "./use-plan-actions";

/** Opens the line for a day. Without one it is today, `null` is "Later". */
type OpenAdd = (day?: DayKey | null) => void;

const AddContext = createContext<OpenAdd | null>(null);

/** Null where there is no plan: for staff, and signed in as somebody else. */
export const useAddTodo = () => useContext(AddContext);

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    target.closest(
      "input, textarea, select, [role=textbox], .monaco-editor",
    ) !== null);

/** "N" and the plus on a phone, on every page. */
export function AddTodoProvider({ children }: { children: React.ReactNode }) {
  const [day, setDay] = useState<DayKey | null | undefined>();
  const [isOpen, setOpen] = useState(false);
  const isPhone = useIsMobile();

  const open = useCallback<OpenAdd>((chosen) => {
    setDay(chosen);
    setOpen(true);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "n") return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.defaultPrevented || isTyping(event.target)) return;
      if (document.querySelector("[role=dialog], [role=menu]")) return;
      event.preventDefault();
      const field = document.querySelector<HTMLElement>(`[${ADD_FIELD}]`);
      if (field?.checkVisibility()) {
        field.focus();
        field.scrollIntoView({ block: "nearest" });
      } else open();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const Line = isPhone ? AddSheet : AddOver;
  return (
    <AddContext.Provider value={open}>
      {children}
      {isOpen && <Line day={day} onClose={() => setOpen(false)} />}
    </AddContext.Provider>
  );
}

interface LineProps {
  day: DayKey | null | undefined;
  onClose: () => void;
}

/** Over any page of a desktop. */
function AddOver({ day, onClose }: LineProps) {
  const now = useNow();
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogPortal>
        <DialogOverlay />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="animate-in fade-in-0 fixed top-[min(9.5rem,18dvh)] left-1/2 z-50 w-160 max-w-[calc(100%-2rem)] -translate-x-1/2 outline-none"
        >
          <DialogPrimitive.Title className="sr-only">
            Add a todo
          </DialogPrimitive.Title>
          <AddLine
            floating
            autoFocus
            day={day === undefined ? dayKeyOf(now) : day}
            onAdded={(_, on) => {
              onClose();
              toast.done(addedWords(on, now));
            }}
          />
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}

/** From the bottom of a phone, right above the keyboard. */
function AddSheet({ day, onClose }: LineProps) {
  const now = useNow();
  const line = useLine(now);
  const { add } = usePlanActions();
  const inset = useKeyboardInset();
  const fallback = day === undefined ? dayKeyOf(now) : day;
  const isEmpty = !line.text.trim();
  // The keyboard would cover a toast.
  const [added, setAdded] = useState("");

  /** Stays open, because the next one often follows at once. */
  function submit() {
    if (isEmpty) return onClose();
    add(line.line, fallback);
    setAdded(addedWords(line.line.day ?? fallback, now));
    line.clear();
  }

  return (
    <Sheet open onOpenChange={onClose}>
      <SheetContent
        side="bottom"
        aria-describedby={undefined}
        style={{ bottom: inset }}
        className="rounded-t-dialog gap-0 border-0 px-4 pt-4.5 pb-[max(1.125rem,env(safe-area-inset-bottom))] [&>[data-slot=close]]:hidden"
      >
        <SheetTitle className="sr-only">Add a todo</SheetTitle>
        <form
          className="flex items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <LineInput
            line={line}
            autoFocus
            aria-label="Add a todo"
            placeholder="Record friday 5pm"
            className="h-11 px-1 text-xl font-[550] tracking-[-0.015em]"
          />
          <button
            type="submit"
            aria-label="Add"
            disabled={isEmpty}
            className="bg-primary text-primary-foreground grid size-11 shrink-0 cursor-pointer place-items-center rounded-full transition-opacity duration-150 disabled:opacity-25"
          >
            <ArrowUp className="size-5" />
          </button>
        </form>
        <div
          // Pressing in here must not take the keyboard away.
          onMouseDown={(event) => event.preventDefault()}
          className="-mx-4 mt-3.5 flex h-8.5 [scrollbar-width:none] items-center gap-2 overflow-x-auto px-4"
        >
          {added && isEmpty ? (
            <p className="text-muted-foreground text-small flex items-center gap-1.75 px-1">
              <Check className="size-4" aria-hidden />
              {added}
            </p>
          ) : (
            <LineChips line={line} now={now} />
          )}
        </div>
        <p role="status" className="sr-only">
          {added}
        </p>
      </SheetContent>
    </Sheet>
  );
}
