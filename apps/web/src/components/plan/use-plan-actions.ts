"use client";

import { useMemo } from "react";

import { haptics } from "@/lib/haptics";
import {
  addTodo,
  moveTo,
  place,
  remove,
  restore,
  tick,
  untick,
} from "@/lib/planner/edits";
import type { Entry } from "@/lib/planner/entries";
import { usePlan } from "@/lib/planner/PlannerProvider";
import { advance, takeBack } from "@/lib/planner/tracker-edits";
import type { Change, TodoFields } from "@/lib/planner/types";
import { dayName } from "@/lib/when";
import { toast } from "@tutly/ui/toast";
import { stepOf } from "@/components/track/words";
import type { DayKey } from "@tutly/utils/engagement";
import { dayKeyOf } from "@tutly/utils/engagement";
import type { ReadLine } from "@tutly/utils/planner";

import { instantOf } from "./words";

/** The day and place of these before a move, to take it back. */
const backTo = (entries: readonly Entry[]): Change[] =>
  entries.map(({ id, todo }) => ({
    id,
    // Course work without a plan goes back to having none.
    set: todo
      ? { day: todo.day, order: todo.order }
      : { deletedAt: new Date() },
  }));

const placeWords = (day: DayKey | null) =>
  day ? dayName(instantOf(day)) : "Later";

/** Everything one can do with a todo. Each is on the screen at once. */
export function usePlanActions() {
  const { todos, change: save } = usePlan();
  return useMemo(() => {
    const change = (changes: readonly Change[]) => save({ todos: changes });
    return {
      add(line: ReadLine, day: DayKey | null) {
        const added = addTodo(todos, line, day);
        change([added]);
        return added;
      },
      set(id: string, set: Partial<TodoFields>) {
        change([{ id, set }]);
      },
      toggle(entry: Entry) {
        const now = new Date();
        void haptics.light();
        const { tracked } = entry;
        if (tracked) {
          const step = stepOf(tracked, dayKeyOf(now));
          save(
            entry.doneAt ? takeBack(tracked, now) : advance(tracked, step, now),
          );
          return;
        }
        change(
          entry.doneAt ? untick(entry, todos, now) : tick(entry, todos, now),
        );
      },
      remove(entry: Entry) {
        const changes = remove(entry, new Date());
        change(changes);
        toast.deleted("Todo", { undo: () => change(restore(changes)) });
      },
      move(entries: readonly Entry[], day: DayKey | null) {
        if (entries.length === 0) return;
        const before = backTo(entries);
        change(entries.map((entry) => moveTo(entry, day)));
        toast.done(`Moved to ${placeWords(day)}`, {
          undo: () => change(before),
        });
      },
      /** By drag, so one sees where it went. */
      place(
        entry: Entry,
        others: readonly Entry[],
        index: number,
        day: DayKey | null,
      ) {
        change(place(entry, others, index, day));
      },
    };
  }, [todos, save]);
}

export type PlanActions = ReturnType<typeof usePlanActions>;
