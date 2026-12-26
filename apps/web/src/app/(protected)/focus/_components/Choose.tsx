"use client";

import { useState } from "react";
import { Play, Plus } from "lucide-react";

import { factsOf, titleOf } from "@/components/plan/facts";
import { usePlanActions } from "@/components/plan/use-plan-actions";
import { countsTime, taskOf } from "@/lib/focus/task";
import { BREAKS, LENGTHS } from "@/lib/focus/timer";
import { changeFocusSettings, useFocusSettings } from "@/lib/focus/settings";
import { useFocusActions } from "@/lib/focus/use-focus";
import type { Entry } from "@/lib/planner/entries";
import { Button } from "@tutly/ui/button";
import { Parts } from "@tutly/ui/parts";
import { cn } from "@tutly/utils";
import { dayKeyOf } from "@tutly/utils/engagement";
import { readLine } from "@tutly/utils/planner";

const HEADING = "text-base font-semibold tracking-[-0.015em]";

function Lengths({
  name,
  values,
  value,
  onChange,
}: {
  name: string;
  values: readonly number[];
  value: number;
  onChange: (minutes: number) => void;
}) {
  // One's own length from the home stands with the usual ones.
  const all = [...new Set([...values, value])].sort((a, b) => a - b);
  return (
    <fieldset className="mb-6">
      <legend className={cn(HEADING, "mb-2.5")}>{name}</legend>
      <div className="flex flex-wrap gap-1.5">
        {all.map((minutes, index) => (
          <label
            key={minutes}
            className="bg-track text-muted-foreground has-checked:bg-foreground has-checked:text-background has-focus-visible:outline-ring grid h-10 cursor-pointer place-items-center rounded-full px-4 font-[550] outline-offset-2 has-focus-visible:outline-2 max-md:flex-1"
          >
            <input
              type="radio"
              name={name}
              checked={minutes === value}
              onChange={() => onChange(minutes)}
              className="sr-only"
            />
            <span>
              {minutes}
              {index === all.length - 1 ? (
                " min"
              ) : (
                <span className="sr-only"> minutes</span>
              )}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const OTHER = "other";

/** What for, and how long. Only for a start without a todo. */
export function Choose({
  choices,
  now,
  onStart,
}: {
  choices: readonly Entry[];
  now: Date;
  onStart: () => void;
}) {
  const [chosen, setChosen] = useState<string>();
  const [text, setText] = useState("");
  const { minutes, rest } = useFocusSettings();
  const { start } = useFocusActions();
  const { add } = usePlanActions();
  const id = chosen ?? choices[0]?.id ?? OTHER;
  const entry = choices.find((choice) => choice.id === id);
  const isReady = entry !== undefined || text.trim() !== "";

  function begin() {
    if (entry) start(taskOf(entry, titleOf(entry)), minutes);
    else {
      // It becomes a todo, so that its minutes have a place.
      const line = readLine(text, now);
      const { id: forId } = add(line, dayKeyOf(now));
      start({ forId, title: line.title, trackerId: null }, minutes);
    }
    onStart();
  }

  return (
    <form
      className="bg-panel rounded-panel grid content-start gap-x-12 p-7 pt-6.5 max-md:rounded-none max-md:bg-transparent max-md:p-0 md:min-h-110 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]"
      onSubmit={(event) => {
        event.preventDefault();
        if (isReady) begin();
      }}
    >
      <fieldset className="max-md:mb-6">
        <legend className={cn(HEADING, "mb-2.5")}>
          What are you working on?
        </legend>
        <div className="md:-mx-3">
          {choices.map((choice) => {
            const short = factsOf(choice, now, { short: true });
            const isTimed = choice.tracked && countsTime(choice.tracked);
            const facts =
              short.length > 0 && !isTimed ? short : factsOf(choice, now);
            return (
              <label
                key={choice.id}
                className="has-checked:bg-background dark:has-checked:bg-raised max-md:has-checked:bg-soft has-focus-visible:outline-ring rounded-item flex min-h-15 cursor-pointer items-center gap-3.5 px-3 py-2 has-focus-visible:outline-2"
              >
                <input
                  type="radio"
                  name="focus-for"
                  checked={choice.id === id}
                  onChange={() => setChosen(choice.id)}
                  className="checked:border-foreground size-5 shrink-0 appearance-none rounded-full border-[1.75px] border-[color-mix(in_srgb,var(--muted-foreground)_45%,var(--background))] outline-none checked:border-[6px]"
                />
                <span className="min-w-0 leading-[1.35]">
                  <b className="line-clamp-2 font-semibold">
                    {titleOf(choice)}
                  </b>
                  {facts.length > 0 && (
                    <Parts className="text-muted-foreground text-sm">
                      {facts}
                    </Parts>
                  )}
                </span>
              </label>
            );
          })}
          <label
            className={cn(
              "rounded-item flex min-h-15 cursor-text items-center gap-3.5 px-3",
              id === OTHER && "bg-background dark:bg-raised max-md:bg-soft",
            )}
          >
            <Plus
              className="text-muted-foreground size-5 shrink-0"
              aria-hidden
            />
            <input
              value={text}
              aria-label="Something else"
              placeholder="Something else"
              maxLength={300}
              onFocus={() => setChosen(OTHER)}
              onChange={(event) => setText(event.target.value)}
              className="placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent font-semibold outline-none placeholder:font-normal max-md:text-base"
            />
          </label>
        </div>
      </fieldset>
      <div>
        <Lengths
          name="How long?"
          values={LENGTHS}
          value={minutes}
          onChange={(next) => changeFocusSettings({ minutes: next })}
        />
        <Lengths
          name="Break"
          values={BREAKS}
          value={rest}
          onChange={(next) => changeFocusSettings({ rest: next })}
        />
        <Button type="submit" disabled={!isReady} className="mt-2 h-11 w-full">
          <Play className="fill-current" />
          Start {minutes} minutes
        </Button>
      </div>
    </form>
  );
}
