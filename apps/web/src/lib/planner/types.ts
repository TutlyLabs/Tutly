import type { RouterInputs, RouterOutputs } from "@/trpc/react";

export type SyncAnswer = RouterOutputs["planner"]["sync"];
export type SyncRequest = RouterInputs["planner"]["sync"];

export type Todo = SyncAnswer["todos"][number];
export type Tracker = SyncAnswer["trackers"][number];
export type TrackerEntry = SyncAnswer["entries"][number];
export type FocusSession = SyncAnswer["sessions"][number];
export type TrackerItem = Tracker["items"][number];
export type SharedTracker = RouterOutputs["planner"]["shared"];

export type CourseWork = RouterOutputs["planner"]["courseWork"];
export type WorkItem = CourseWork["items"][number];

/** What is kept on every device of a student. */
export interface Rows {
  todos: Todo;
  trackers: Tracker;
  entries: TrackerEntry;
  sessions: FocusSession;
}
export type Kind = keyof Rows;
export type Fields<K extends Kind> = Omit<Rows[K], "id" | "createdAt">;
export type TodoFields = Fields<"todos">;

/** What a person did: the new values of some fields of one row. */
export interface Change<K extends Kind = "todos"> {
  id: string;
  set: Partial<Fields<K>>;
}

/** Several things that belong together, such as a tick and the end of a list. */
export type Changes = { [K in Kind]?: readonly Change<K>[] };
