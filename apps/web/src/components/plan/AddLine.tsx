"use client";

import { useRef, useState } from "react";
import { Plus } from "lucide-react";

import { useNow } from "@/lib/planner/PlannerProvider";
import { cn } from "@tutly/utils";
import type { DayKey } from "@tutly/utils/engagement";
import { dayKeyOf } from "@tutly/utils/engagement";

import { Ring } from "./Tick";
import { LineChips } from "./LineChips";
import { LineInput } from "./LineInput";
import { useLine } from "./use-line";
import { usePlanActions } from "./use-plan-actions";
import { momentWords } from "./words";

/** The key that opens it finds the field by this mark. */
export const ADD_FIELD = "data-add-todo";

/**
 * One line to add a todo: "DBMS record friday 5pm". Below it stands what will
 * become of it.
 */
export function AddLine({
  day,
  placeholder = "Add a todo",
  floating,
  autoFocus,
  onAdded,
  onLeave,
}: {
  /** When the line names no day. `null` is "Later". */
  day: DayKey | null;
  placeholder?: string;
  /** Over another page: the field itself floats, and Enter closes it. */
  floating?: boolean;
  autoFocus?: boolean;
  onAdded?: (title: string, day: DayKey | null) => void;
  onLeave?: () => void;
}) {
  const now = useNow();
  const line = useLine(now);
  const { add } = usePlanActions();
  const box = useRef<HTMLDivElement>(null);
  const [isInside, setInside] = useState(false);
  const isOpen = line.text.trim() !== "" && (isInside || floating);
  const { title, ...understood } = line.line;
  const chosenDay = understood.day ?? day;

  function submit() {
    if (!line.text.trim()) return;
    add(line.line, day);
    line.clear();
    onAdded?.(title, chosenDay);
  }

  return (
    <div
      ref={box}
      className="relative"
      onFocus={() => setInside(true)}
      onBlur={({ relatedTarget }) => {
        // A menu of the chips is outside, but belongs to it.
        const isMenu = relatedTarget?.closest("[role=menu]");
        if (!box.current?.contains(relatedTarget) && !isMenu) setInside(false);
      }}
    >
      <label
        className={cn(
          "flex h-12.5 cursor-text items-center gap-3 rounded-2xl pr-3 pl-4 text-[0.9375rem]",
          "has-[input:focus-visible]:outline-2 has-[input:focus-visible]:-outline-offset-1 has-[input:focus-visible]:outline-(--ring)",
          floating
            ? "bg-raised shadow-(--dialog-shadow)"
            : "bg-panel has-[input:focus]:bg-background transition-colors duration-150",
        )}
      >
        <Plus className="text-muted-foreground size-4.5 shrink-0" aria-hidden />
        <LineInput
          line={line}
          {...{ [ADD_FIELD]: "" }}
          aria-label={placeholder}
          aria-describedby={isOpen ? "add-line-result" : undefined}
          placeholder={placeholder}
          autoFocus={autoFocus}
          className="h-12.5"
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Enter") {
              event.preventDefault();
              submit();
            }
            if (event.key === "Escape") {
              if (line.text) line.clear();
              else {
                event.currentTarget.blur();
                onLeave?.();
              }
            }
          }}
        />
        {!line.text && (
          <kbd className="bg-track text-muted-foreground grid size-6.5 place-items-center rounded-[7px] font-sans text-[0.78125rem] font-semibold">
            N
          </kbd>
        )}
      </label>
      {isOpen && (
        <div
          // Pressing in here must not take the focus from the text.
          onMouseDown={(event) => event.preventDefault()}
          className="bg-raised shadow-float rounded-box animate-in fade-in-0 absolute inset-x-0 top-full z-20 mt-2 px-3.5 pt-2 pb-3.5 duration-150"
        >
          <div className="flex items-center gap-3 pt-1.5 pb-2.5 pl-1.75">
            <Ring isOn={false} />
            <p id="add-line-result" aria-live="polite" className="min-w-0">
              <b className="text-item block truncate">{title}</b>
              <span className="text-muted-foreground text-small block">
                {momentWords({ ...understood, day: chosenDay }, now)}
              </span>
            </p>
          </div>
          <div className="border-line flex flex-wrap items-center gap-2 border-t pt-3">
            <LineChips line={line} now={now} />
            <small className="text-muted-foreground ml-auto text-[0.84375rem] max-xl:hidden">
              {floating
                ? "Enter adds it. You stay on this page."
                : "You can also write “tomorrow 7am”, “every monday” or “30 min”."}
            </small>
          </div>
        </div>
      )}
    </div>
  );
}

/** What to say when a new todo went to a day that is not on the page. */
export const addedWords = (day: DayKey | null, now: Date) =>
  day === dayKeyOf(now)
    ? "Added to today"
    : `Added to ${momentWords({ day, time: null, due: null }, now).replace(", no day yet", "")}`;
