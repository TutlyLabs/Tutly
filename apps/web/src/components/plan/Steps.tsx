"use client";

import { useRef, useState } from "react";
import { Plus, X } from "lucide-react";

import { addStep, tickStep } from "@/lib/planner/edits";
import type { Entry } from "@/lib/planner/entries";
import { usePlan } from "@/lib/planner/PlannerProvider";
import type { Change, Todo } from "@/lib/planner/types";
import { cn } from "@tutly/utils";

import { FIELD } from "./GrowingText";
import { Ring } from "./Tick";

const MAX_LENGTH = 300;

function Step({ step, onLeave }: { step: Todo; onLeave: () => void }) {
  const { change } = usePlan();
  const isDone = step.doneAt !== null;
  const remove = () =>
    change({ todos: [{ id: step.id, set: { deletedAt: new Date() } }] });
  return (
    <li className="group/step flex items-center gap-2.75">
      <button
        type="button"
        role="checkbox"
        aria-checked={isDone}
        aria-label={step.title}
        onClick={() => change({ todos: [tickStep(step, new Date())] })}
        className="relative cursor-pointer rounded-full after:absolute after:-inset-3"
      >
        <Ring isOn={isDone} className="size-5" />
      </button>
      <input
        value={step.title}
        aria-label="Step"
        maxLength={MAX_LENGTH}
        enterKeyHint="next"
        onChange={(event) =>
          change({
            todos: [{ id: step.id, set: { title: event.target.value } }],
          })
        }
        onKeyDown={(event) => {
          if (event.key === "Enter") onLeave();
          if (event.key === "Backspace" && !step.title) {
            event.preventDefault();
            remove();
            onLeave();
          }
        }}
        onBlur={() => !step.title.trim() && remove()}
        className={cn(
          "min-w-0 flex-1 bg-transparent py-1.5 max-md:py-2.25 max-md:text-base",
          FIELD,
          isDone && "text-muted-foreground",
        )}
      />
      <button
        type="button"
        aria-label={`Delete ${step.title}`}
        onClick={remove}
        className="text-muted-foreground hover:text-foreground relative cursor-pointer opacity-0 transition-opacity duration-150 group-focus-within/step:opacity-100 group-hover/step:opacity-100 after:absolute after:-inset-2.5"
      >
        <X className="size-4" />
      </button>
    </li>
  );
}

/** The steps of a todo, and one line to write the next. */
export function Steps({
  entry: { id, steps },
  className,
}: {
  entry: Entry;
  className?: string;
}) {
  const { todos, change } = usePlan();
  const [text, setText] = useState("");
  const next = useRef<HTMLInputElement>(null);

  /** Several lines at once are several steps, such as a pasted syllabus. */
  function add(lines: string[]) {
    let known = todos;
    const changes = lines.map((line): Change => {
      const added = addStep(known, id, line.slice(0, MAX_LENGTH));
      known = [...known, { ...steps[0], ...added.set, id: added.id } as Todo];
      return added;
    });
    change({ todos: changes });
    setText("");
  }

  return (
    <ul className={className}>
      {steps.map((step) => (
        <Step key={step.id} step={step} onLeave={() => next.current?.focus()} />
      ))}
      <li className="flex items-center gap-2.75">
        <Plus className="text-muted-foreground mx-0.75 size-3.5" aria-hidden />
        <input
          ref={next}
          value={text}
          aria-label="Add a step"
          placeholder="Add a step"
          maxLength={MAX_LENGTH}
          enterKeyHint="next"
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
            event.preventDefault();
            if (text.trim()) add([text.trim()]);
          }}
          onBlur={() => text.trim() && add([text.trim()])}
          onPaste={(event) => {
            const lines = event.clipboardData
              .getData("text")
              .split("\n")
              .map((line) =>
                line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").trim(),
              )
              .filter(Boolean);
            if (lines.length < 2) return;
            event.preventDefault();
            add(lines.slice(0, 100));
          }}
          className={cn(
            "placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent py-1.5 max-md:py-2.25 max-md:text-base",
            FIELD,
          )}
        />
      </li>
    </ul>
  );
}
