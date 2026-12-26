"use client";

import { useId, useRef, useState } from "react";
import { X } from "lucide-react";

import { cn } from "@tutly/utils";

import type { ReaderChoice } from "./words";

/** Chips for who reads it, and a field that suggests more of them. */
export function ReaderField({
  labelId,
  choices,
  chosen,
  onAdd,
  onRemove,
}: {
  labelId: string;
  choices: ReaderChoice[];
  chosen: ReaderChoice[];
  onAdd: (choice: ReaderChoice) => void;
  onRemove: (key: string) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [isOpen, setOpen] = useState(false);
  const [at, setAt] = useState(0);

  const words = text.trim().toLowerCase();
  const left = choices.filter(
    ({ key, label }) =>
      label.toLowerCase().includes(words) &&
      !chosen.some((choice) => choice.key === key),
  );
  const current = Math.min(at, left.length - 1);
  const last = chosen[chosen.length - 1];

  const add = (choice: ReaderChoice | undefined) => {
    if (!choice) return;
    onAdd(choice);
    setText("");
    setAt(0);
  };
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Backspace" && text === "" && last) {
      onRemove(last.key);
    } else if (event.key === "Escape" && isOpen) {
      event.preventDefault();
      setOpen(false);
    } else if (event.key === "Enter") {
      // Enter in a form would send it.
      event.preventDefault();
      if (isOpen) add(left[current]);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      const step = event.key === "ArrowDown" ? 1 : -1;
      setAt(Math.max(0, Math.min(left.length - 1, current + step)));
    }
  };

  return (
    <div className="relative">
      <div
        onClick={() => input.current?.focus()}
        className="focus-within:ring-ring flex min-h-11.5 cursor-text flex-wrap items-center gap-1.5 rounded-(--field-radius) bg-(--field-bg) px-2 py-1.75 focus-within:ring-2"
      >
        {chosen.map(({ key, label }) => (
          <span
            key={key}
            className="bg-track flex h-8 max-w-full items-center gap-0.5 rounded-full pr-1 pl-3 text-[0.90625rem] font-[550]"
          >
            <span className="truncate">{label}</span>
            <button
              type="button"
              onClick={() => onRemove(key)}
              aria-label={`Take out ${label}`}
              className="text-muted-foreground hover:text-foreground grid size-6 shrink-0 cursor-pointer place-items-center rounded-full"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          </span>
        ))}
        <input
          ref={input}
          role="combobox"
          aria-labelledby={labelId}
          aria-expanded={isOpen}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={
            isOpen && left[current] ? `${id}-${left[current].key}` : undefined
          }
          autoComplete="off"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setOpen(true);
            setAt(0);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
          placeholder={
            chosen.length === 0 ? "Choose a course or a role" : "Add another"
          }
          className="placeholder:text-muted-foreground h-8 min-w-40 flex-1 bg-transparent px-1.5 text-base outline-none! md:text-[0.90625rem]"
        />
      </div>
      {isOpen && (
        <ul
          id={`${id}-list`}
          role="listbox"
          aria-labelledby={labelId}
          // The field keeps the focus, so the list stays.
          onMouseDown={(event) => event.preventDefault()}
          className="bg-popover shadow-float absolute inset-x-0 top-full z-20 mt-1.5 max-h-72 overflow-y-auto rounded-2xl p-1.5"
        >
          {left.map((choice, index) => (
            <li
              key={choice.key}
              id={`${id}-${choice.key}`}
              role="option"
              aria-selected={index === current}
              onMouseMove={() => setAt(index)}
              onClick={() => add(choice)}
              className={cn(
                "cursor-pointer truncate rounded-[0.625rem] px-3 py-2 text-[0.90625rem]",
                index === current && "bg-soft dark:bg-track",
              )}
            >
              {choice.label}
            </li>
          ))}
          {left.length === 0 && (
            <li className="text-muted-foreground px-3 py-2 text-[0.90625rem]">
              {words ? "No course or role with this name." : "Nothing is left."}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
