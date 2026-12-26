"use client";

import { createContext, useContext } from "react";

/** Empty outside of the shell, such as on a public profile. */
export const CourseMarks = createContext<ReadonlyMap<string, string | null>>(
  new Map(),
);

/** The mark that staff chose for the course with this title. */
export const useCourseMark = (title: string) =>
  useContext(CourseMarks).get(title);
