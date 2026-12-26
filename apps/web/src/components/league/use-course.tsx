"use client";

import { useState } from "react";

import { CoursePicker } from "@/components/learn/CoursePicker";
import type { RouterOutputs } from "@/trpc/react";
import { EmptyState } from "@tutly/ui/empty-state";

type Filters = RouterOutputs["leaderboard"]["getFilters"];

/** The chosen course and, with more than one, the way to choose another. */
export function useCourse(filters: Filters | undefined) {
  const [chosen, setChosen] = useState<string>();
  const courses = (filters?.courses ?? []).filter((one) => one.isPublished);
  const course = courses.find(({ id }) => id === chosen) ?? courses[0];
  const scopes = courses.map(({ id, title }) => ({
    id,
    title,
    detail: "",
    courseIds: [id],
  }));
  const scope = scopes.find(({ id }) => id === course?.id);
  return {
    course,
    picker: scope && scopes.length > 1 && (
      <CoursePicker scopes={scopes} scope={scope} onChange={setChosen} />
    ),
  };
}

export const NoCourse = () => (
  <EmptyState thing="books" title="No course yet">
    Rankings show here as soon as there is one.
  </EmptyState>
);
