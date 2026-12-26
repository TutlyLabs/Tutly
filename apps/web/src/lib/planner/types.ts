import type { RouterInputs, RouterOutputs } from "@/trpc/react";

export type Todo = RouterOutputs["planner"]["sync"]["todos"][number];
export type SyncAnswer = RouterOutputs["planner"]["sync"];
export type SyncRequest = RouterInputs["planner"]["sync"];
export type CourseWork = RouterOutputs["planner"]["courseWork"];
export type WorkItem = CourseWork["items"][number];

export type TodoFields = Omit<Todo, "id" | "createdAt">;
/** What a person did: the new values of some fields of one todo. */
export interface Change {
  id: string;
  set: Partial<TodoFields>;
}
