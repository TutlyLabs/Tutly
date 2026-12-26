import type { RouterOutputs } from "@/trpc/react";

export type Practice = RouterOutputs["exercises"]["practice"];
export type Exercise = Practice["exercises"][number];
export type Level = NonNullable<Exercise["difficulty"]>;

export const LEVELS: Record<Level, string> = {
  EASY: "Easy",
  MEDIUM: "Medium",
  HARD: "Hard",
};
const RANK = Object.keys(LEVELS);
const rankOf = ({ difficulty }: Exercise) =>
  difficulty ? RANK.indexOf(difficulty) : RANK.length;

export interface Topic {
  /** `null`: the teacher named none. */
  name: string | null;
  exercises: Exercise[];
  solved: number;
}

/** In the order the teacher began them, and the easy ones first in each. */
export function topicsOf(exercises: readonly Exercise[]): Topic[] {
  const names = [...new Set(exercises.map(({ topics }) => topics[0] ?? null))];
  return names
    .sort((a, b) => Number(a === null) - Number(b === null))
    .map((name) => {
      const own = exercises
        .filter(({ topics }) => (topics[0] ?? null) === name)
        .sort((a, b) => rankOf(a) - rankOf(b));
      return {
        name,
        exercises: own,
        solved: own.filter(({ isSolved }) => isSolved).length,
      };
    });
}

const timeOf = ({ handedInAt, savedAt }: Exercise) =>
  Math.max(handedInAt?.getTime() ?? 0, savedAt?.getTime() ?? 0);

/**
 * What to go on with: the one that was worked on last and is not solved yet,
 * otherwise the first open one, in the topic of the last work if it has one.
 */
export function nextOf(topics: readonly Topic[]): Exercise | null {
  const all = topics.flatMap(({ exercises }) => exercises);
  const [last] = [...all].sort((a, b) => timeOf(b) - timeOf(a));
  if (!last) return null;
  if (timeOf(last) > 0 && !last.isSolved) return last;
  const open = (list: readonly Exercise[] = []) =>
    list.find(({ isSolved }) => !isSolved);
  const sameTopic =
    timeOf(last) > 0
      ? topics.find(({ exercises }) => exercises.includes(last))
      : undefined;
  return open(sameTopic?.exercises) ?? open(all) ?? null;
}

export interface Wanted {
  text: string;
  level: Level | null;
  courseId: string | null;
}

export const isWanted =
  ({ text, level, courseId }: Wanted) =>
  ({ title, topics, difficulty, course }: Exercise) =>
    (!level || difficulty === level) &&
    (!courseId || course.id === courseId) &&
    [title, ...topics]
      .join(" ")
      .toLowerCase()
      .includes(text.trim().toLowerCase());

/** Solved and all, for each level that is there. */
export const byLevel = (exercises: readonly Exercise[]) =>
  (Object.keys(LEVELS) as Level[]).flatMap((level) => {
    const own = exercises.filter(({ difficulty }) => difficulty === level);
    return own.length === 0
      ? []
      : [
          {
            level,
            solved: own.filter(({ isSolved }) => isSolved).length,
            total: own.length,
          },
        ];
  });
