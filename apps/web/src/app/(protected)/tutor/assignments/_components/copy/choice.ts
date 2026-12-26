import type { RouterInputs, RouterOutputs } from "@/trpc/react";

export type CopyOptions = RouterOutputs["attachments"]["getCopyOptions"];
export type CopyItem = CopyOptions["assignments"][number];
type CopyInput = RouterInputs["attachments"]["copyAssignments"];

/** Each chosen assignment with its class in the first of the target courses. */
export type Choice = ReadonlyMap<string, string | null>;

/** In every course to copy into, so there is nothing left to do. */
export const isThere = ({ into }: Pick<CopyItem, "into">) =>
  into.every(({ alreadyThere }) => alreadyThere);

export const suggestedClass = ({ into }: Pick<CopyItem, "into">) =>
  into[0]?.suggestedClassId ?? null;

type Options = {
  into: Pick<CopyOptions["into"][number], "id" | "classes">[];
  assignments: Pick<CopyItem, "id" | "into">[];
};

/**
 * What to copy into each course. A class is chosen for the first course, the
 * others use their class with the same number. What is there already stays.
 */
export function copiesOf(
  { into, assignments }: Options,
  chosen: Choice,
): CopyInput["into"] {
  const numberOf = new Map(
    into[0]?.classes.map(({ id, number }) => [id, number]),
  );
  return into.flatMap(({ id: courseId, classes }, position) => {
    const copies = assignments.flatMap((item) => {
      const classId = chosen.get(item.id);
      if (classId === undefined || item.into[position]?.alreadyThere) return [];
      if (position === 0 || classId === null) return [{ id: item.id, classId }];
      const number = numberOf.get(classId) ?? null;
      const same = classes.find((cls) => cls.number === number);
      return [{ id: item.id, classId: (number !== null && same?.id) || null }];
    });
    return copies.length > 0 ? [{ courseId, assignments: copies }] : [];
  });
}
