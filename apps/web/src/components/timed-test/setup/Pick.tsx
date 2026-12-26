"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

import { Button } from "@tutly/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { Input } from "@tutly/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@tutly/ui/popover";
import { cn } from "@tutly/utils";

const CHIP =
  "bg-soft hover:bg-track has-focus-visible:outline-ring focus-visible:outline-ring mx-0.25 inline-flex h-8.5 max-w-full cursor-pointer items-center gap-1.5 rounded-[0.6875rem] pr-2.5 pl-3.25 align-middle text-[0.96875rem] leading-none font-semibold whitespace-nowrap transition-colors duration-150 has-focus-visible:outline-2 focus-visible:outline-2 [&_svg]:size-3.75 [&_svg]:text-muted-foreground";

export interface Choice<T extends string> {
  value: T;
  label: string;
}

/** A word in a sentence that can be changed. */
export function Pick<T extends string>({
  label,
  value,
  choices,
  onChange,
}: {
  /** What is chosen here, for a screen reader. */
  label: string;
  value: T;
  choices: readonly Choice<T>[];
  onChange: (value: T) => void;
}) {
  const chosen = choices.find((choice) => choice.value === value);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`${label}: ${chosen?.label ?? ""}`}
        className={CHIP}
      >
        <span className="truncate">{chosen?.label}</span>
        <ChevronDown aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuRadioGroup
          value={value}
          onValueChange={(next) => onChange(next as T)}
        >
          {choices.map((choice) => (
            <DropdownMenuRadioItem key={choice.value} value={choice.value}>
              {choice.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The field of the device itself, which every phone knows, behind the words. */
export function PickMoment({
  type,
  label,
  value,
  min,
  children,
  onChange,
}: {
  type: "date" | "time";
  label: string;
  /** As the field takes it: "2026-12-28" or "10:00". */
  value: string;
  min?: string;
  children: React.ReactNode;
  onChange: (value: string) => void;
}) {
  return (
    <label className={cn(CHIP, "relative")}>
      {children}
      <ChevronDown aria-hidden />
      <input
        type={type}
        aria-label={label}
        value={value}
        min={min}
        onClick={(event) => {
          try {
            event.currentTarget.showPicker();
          } catch {
            // Then it is typed.
          }
        }}
        onChange={(event) =>
          event.currentTarget.value && onChange(event.currentTarget.value)
        }
        className="absolute inset-0 size-full cursor-pointer opacity-0"
      />
    </label>
  );
}

/** A number: the usual ones, or any other. */
export function PickNumber({
  label,
  unit,
  value,
  usual,
  max,
  none,
  onChange,
}: {
  label: string;
  /** "minutes" */
  unit: string;
  value: number | null;
  usual: number[];
  max: number;
  /** The words for no number at all. */
  none: string;
  onChange: (value: number | null) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const words = (number: number | null) =>
    number === null ? none : `${number} ${unit}`;
  const choose = (number: number | null) => {
    onChange(number);
    setTyped("");
    setIsOpen(false);
  };
  const number = Number(typed);
  const isPossible = Number.isInteger(number) && number >= 1 && number <= max;
  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger aria-label={`${label}: ${words(value)}`} className={CHIP}>
        {words(value)}
        <ChevronDown aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-3">
        <div className="grid grid-cols-3 gap-1.5">
          {usual.map((one) => (
            <button
              key={one}
              type="button"
              aria-pressed={one === value}
              onClick={() => choose(one)}
              className={cn(
                "h-9.5 cursor-pointer rounded-full text-[0.9375rem] font-semibold transition-colors duration-150",
                one === value
                  ? "bg-primary text-primary-foreground"
                  : "bg-soft hover:bg-track",
              )}
            >
              {one}
            </button>
          ))}
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            // The menu may stand inside another form.
            event.stopPropagation();
            if (isPossible) choose(number);
          }}
          className="mt-2.5 flex gap-2"
        >
          <Input
            type="number"
            inputMode="numeric"
            min={1}
            max={max}
            value={typed}
            aria-label={`Another number of ${unit}`}
            placeholder={`Other ${unit}`}
            onChange={(event) => setTyped(event.currentTarget.value)}
          />
          <Button type="submit" variant="secondary" disabled={!isPossible}>
            Set
          </Button>
        </form>
        <button
          type="button"
          aria-pressed={value === null}
          onClick={() => choose(null)}
          className="hover:bg-soft mt-1.5 w-full cursor-pointer rounded-full px-3 py-2 text-left text-[0.9375rem] font-medium"
        >
          {none.charAt(0).toUpperCase() + none.slice(1)}
        </button>
      </PopoverContent>
    </Popover>
  );
}
