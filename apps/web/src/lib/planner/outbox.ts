import type { Change, SyncAnswer, Todo, TodoFields } from "./types";

/** Changes of one todo that the server has not confirmed yet. */
export interface Unsent {
  set: Partial<TodoFields>;
  /** When each field was changed, by the clock of this device. */
  at: Partial<Record<keyof TodoFields, number>>;
}

const EMPTY: TodoFields = {
  parentId: null,
  title: "",
  note: "",
  day: null,
  time: null,
  due: null,
  minutes: null,
  repeat: null,
  order: 0,
  doneAt: null,
  deletedAt: null,
};

export function addChange(
  before: Unsent | undefined,
  { set }: Change,
  now: number,
): Unsent {
  const at = Object.fromEntries(Object.keys(set).map((name) => [name, now]));
  return { set: { ...before?.set, ...set }, at: { ...before?.at, ...at } };
}

/** What is left after `sent` was confirmed: fields changed since then. */
export function withoutSent(now: Unsent, sent: Unsent): Unsent | undefined {
  const names = (Object.keys(now.set) as (keyof TodoFields)[]).filter(
    (name) => now.at[name] !== sent.at[name],
  );
  if (names.length === 0) return undefined;
  const pick = <T extends object>(from: T) =>
    Object.fromEntries(names.map((name) => [name, from[name as keyof T]])) as T;
  return { set: pick(now.set), at: pick(now.at) };
}

/** What the server knows with one's own unsent changes on top. */
export function withUnsent(
  known: ReadonlyMap<string, Todo>,
  unsent: ReadonlyMap<string, Unsent>,
): Todo[] {
  const todos = new Map(known);
  for (const [id, { set, at }] of unsent) {
    const before = known.get(id) ?? {
      ...EMPTY,
      id,
      createdAt: new Date(Math.min(...Object.values(at))),
    };
    todos.set(id, { ...before, ...set });
  }
  return [...todos.values()].filter(({ deletedAt }) => !deletedAt);
}

export function withAnswer(
  known: ReadonlyMap<string, Todo>,
  { isAll, todos }: Pick<SyncAnswer, "isAll" | "todos">,
): Map<string, Todo> {
  const next = new Map(isAll ? [] : known);
  for (const todo of todos) {
    if (todo.deletedAt) next.delete(todo.id);
    else next.set(todo.id, todo);
  }
  return next;
}
