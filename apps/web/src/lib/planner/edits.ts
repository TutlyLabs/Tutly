import type { DayKey } from "@tutly/utils/engagement";
import type { ReadLine } from "@tutly/utils/planner";
import { randomKey } from "@/lib/idempotency-key";
import { dayKeyOf } from "@tutly/utils/engagement";
import { nextDay } from "@tutly/utils/planner";

import type { Entry } from "./entries";
import type { Change, Todo, TodoFields } from "./types";

/** Each answers what to change, so that everything can be undone and tested. */

const afterLast = (todos: readonly Todo[], parentId: string | null = null) =>
  Math.floor(
    todos
      .filter((todo) => todo.parentId === parentId)
      .reduce((last, { order }) => Math.max(last, order), 0),
  ) + 1;

/** `day` is used when the line names none; `null` is "Later". */
export function addTodo(
  todos: readonly Todo[],
  { found: _found, ...line }: ReadLine,
  day: DayKey | null,
): Change {
  return {
    id: randomKey(),
    set: { ...line, day: line.day ?? day, order: afterLast(todos) },
  };
}

export const addStep = (
  todos: readonly Todo[],
  parentId: string,
  title: string,
): Change => ({
  id: randomKey(),
  set: { title, parentId, order: afterLast(todos, parentId) },
});

/** "a~2026-12-26": every device makes the same id for the same day. */
const idOn = (id: string, day: DayKey) => `${id.split("~")[0]}~${day}`;

const copyOf = (
  { id: _id, createdAt: _createdAt, ...fields }: Todo,
  more: Partial<TodoFields>,
): TodoFields => ({ ...fields, doneAt: null, deletedAt: null, ...more });

/** The next one of a repeat, with all of its steps open again. */
function nextOf({ todo, steps }: Entry, tickedAt: Date): Change[] {
  if (!todo?.repeat || !todo.day) return [];
  const day = nextDay(todo.repeat, todo.day, dayKeyOf(tickedAt));
  if (!day) return [];
  const id = idOn(todo.id, day);
  return [
    { id, set: copyOf(todo, { day }) },
    ...steps.map((step) => ({
      id: idOn(step.id, day),
      set: copyOf(step, { parentId: id }),
    })),
  ];
}

const setDone = (todo: Todo, doneAt: Date | null): Change => ({
  id: todo.id,
  set: { doneAt },
});

export function tick(
  entry: Entry,
  todos: readonly Todo[],
  now: Date,
): Change[] {
  if (!entry.todo || entry.work) return [];
  const next = nextOf(entry, now);
  const isMade = todos.some(({ id }) => id === next[0]?.id);
  return [
    setDone(entry.todo, now),
    ...entry.steps
      .filter(({ doneAt }) => !doneAt)
      .map((step) => setDone(step, now)),
    ...(isMade ? [] : next),
  ];
}

/** Takes the next one of a repeat back too, unless something is done there. */
export function untick(
  entry: Entry,
  todos: readonly Todo[],
  now: Date,
): Change[] {
  const { todo, steps } = entry;
  if (!todo?.doneAt) return [];
  const doneAt = todo.doneAt;
  const made = new Set(nextOf(entry, doneAt).map(({ id }) => id));
  const next = todos.filter(({ id }) => made.has(id));
  const isUsed = next.some((other) => other.doneAt);
  return [
    setDone(todo, null),
    // Steps that were ticked together with it.
    ...steps
      .filter((step) => step.doneAt?.getTime() === doneAt.getTime())
      .map((step) => setDone(step, null)),
    ...(isUsed ? [] : next.map(({ id }) => ({ id, set: { deletedAt: now } }))),
  ];
}

export const tickStep = (step: Todo, now: Date): Change =>
  setDone(step, step.doneAt ? null : now);

export const remove = ({ todo, steps }: Entry, now: Date): Change[] =>
  [...(todo ? [todo] : []), ...steps].map(({ id }) => ({
    id,
    set: { deletedAt: now },
  }));

export const restore = (removed: readonly Change[]): Change[] =>
  removed.map(({ id }) => ({ id, set: { deletedAt: null } }));

/** `null` is "Later". */
export const moveTo = (
  { id, todo, order }: Entry,
  day: DayKey | null,
): Change => ({ id, set: todo ? { day } : { day, order } });

/**
 * Puts one entry between others of a list, by drag. `entries` is the list
 * without it. Things with a time keep their place.
 */
export function place(
  entry: Entry,
  entries: readonly Entry[],
  index: number,
  day: DayKey | null,
): Change[] {
  const before = entries
    .slice(0, index)
    .filter(({ time }) => time === null)
    .pop();
  const after = entries.slice(index).find(({ time }) => time === null);
  const between =
    before && after
      ? (before.order + after.order) / 2
      : before
        ? before.order + 1
        : after
          ? after.order - 1
          : entry.order;
  const isTight =
    before !== undefined &&
    after !== undefined &&
    after.order - before.order < 1e-6;
  if (!isTight) return [{ id: entry.id, set: { day, order: between } }];

  const all = [...entries.slice(0, index), entry, ...entries.slice(index)];
  return all
    .filter(({ time }) => time === null)
    .map((item, order) => ({
      id: item.id,
      set: item === entry || !item.todo ? { day, order } : { order },
    }));
}
