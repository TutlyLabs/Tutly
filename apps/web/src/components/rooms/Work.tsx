"use client";

import { useState } from "react";
import { MessageCircle, Plus } from "lucide-react";

import { factsOf, titleOf } from "@/components/plan/facts";
import { Steps } from "@/components/plan/Steps";
import { usePlanActions } from "@/components/plan/use-plan-actions";
import { choicesOf, taskOf } from "@/lib/focus/task";
import type { Task } from "@/lib/focus/timer";
import { todayOf } from "@/lib/planner/entries";
import { useEntries } from "@/lib/planner/use-entries";
import type { Seat } from "@/lib/rooms/seat";
import { timeOfDay } from "@/lib/when";
import { Button } from "@tutly/ui/button";
import { Parts } from "@tutly/ui/parts";
import { dayKeyOf } from "@tutly/utils/engagement";
import { readLine } from "@tutly/utils/planner";

/** More of them only when asked for. */
const SHOWN = 4;

export const HEADING = "text-base font-semibold tracking-[-0.015em]";

/** Asked first, because the friends see the name of it. */
function Ask({
  now,
  onChoose,
  onCancel,
}: {
  now: Date;
  onChoose: (task: Task) => void;
  onCancel?: () => void;
}) {
  const { entries } = useEntries(dayKeyOf(now));
  const { add } = usePlanActions();
  const [text, setText] = useState("");
  const [isAll, setAll] = useState(false);
  const all = choicesOf(todayOf(entries, now).open, entries);
  // One more takes no more place than the words for it.
  const choices = isAll || all.length <= SHOWN + 1 ? all : all.slice(0, SHOWN);
  return (
    <>
      <h2 className={HEADING}>What are you working on?</h2>
      <p className="text-muted-foreground mt-0.5 mb-2 text-sm">
        Your friends see its name.
      </p>
      <ul className="-mx-2">
        {choices.map((choice) => {
          const title = titleOf(choice);
          return (
            <li key={choice.id}>
              <button
                type="button"
                onClick={() => onChoose(taskOf(choice, title))}
                className="hover:bg-track rounded-item w-full cursor-pointer px-2 py-1.75 text-left leading-[1.35] transition-colors duration-150"
              >
                <b className="line-clamp-2 text-[0.96875rem] font-semibold">
                  {title}
                </b>
                <Parts className="text-muted-foreground text-sm">
                  {factsOf(choice, now, { short: true })}
                </Parts>
              </button>
            </li>
          );
        })}
      </ul>
      {choices.length < all.length && (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="text-muted-foreground hover:text-foreground text-small cursor-pointer self-start py-1.5 font-medium"
        >
          {all.length - choices.length} more
        </button>
      )}
      <form
        className="bg-track mt-2 flex h-11 items-center gap-2 rounded-(--field-radius) pr-1.5 pl-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!text.trim()) return;
          const line = readLine(text, now);
          const { id } = add(line, dayKeyOf(now));
          onChoose({ forId: id, title: line.title, trackerId: null });
        }}
      >
        <Plus className="text-muted-foreground size-4.5 shrink-0" aria-hidden />
        <input
          value={text}
          aria-label="Something else"
          placeholder="Something else"
          maxLength={300}
          onChange={(event) => setText(event.target.value)}
          className="placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent outline-none max-md:text-base"
        />
        {text.trim() && (
          <Button type="submit" size="sm">
            Add
          </Button>
        )}
      </form>
      {onCancel && (
        <button
          type="button"
          onClick={onCancel}
          className="text-muted-foreground hover:text-foreground text-small mt-3 cursor-pointer self-start font-medium"
        >
          Cancel
        </button>
      )}
    </>
  );
}

/** The own todo with its steps. Only its name is seen by the others. */
export function Work({
  seat,
  now,
  onChoose,
}: {
  seat: Seat;
  now: Date;
  onChoose: (task: Task) => void;
}) {
  const { entries } = useEntries(dayKeyOf(now));
  const [isChanging, setChanging] = useState(false);
  const { task } = seat;
  if (!task || isChanging)
    return (
      <Ask
        now={now}
        onChoose={(next) => {
          setChanging(false);
          onChoose(next);
        }}
        onCancel={task ? () => setChanging(false) : undefined}
      />
    );
  const entry = entries.find(({ id }) => id === task.forId);
  return (
    <>
      <h2 className={HEADING}>You are working on</h2>
      <p className="mt-1 mb-1.5 leading-[1.4]">
        <b className="font-semibold">{task.title}</b>
        <button
          type="button"
          onClick={() => setChanging(true)}
          className="text-muted-foreground hover:text-foreground ml-2 cursor-pointer text-sm underline underline-offset-3"
        >
          Change
        </button>
      </p>
      {entry?.todo && !entry.work && <Steps entry={entry} />}
    </>
  );
}

export const ChatLater = ({ at }: { at: Date }) => (
  <p className="text-muted-foreground border-track mt-4.5 flex items-start gap-2.25 border-t pt-4 text-[0.90625rem] leading-[1.4]">
    <MessageCircle className="mt-0.5 size-4.25 shrink-0" aria-hidden />
    The chat opens in the break, at {timeOfDay(at)}.
  </p>
);
