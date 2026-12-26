import type { RouterOutputs } from "@/trpc/react";

import { answerKey } from "../reports/upload";

type OpenNameOfCourse = RouterOutputs["attendances"]["openNames"][number];

export interface OpenName extends OpenNameOfCourse {
  key: string;
  courseId: string;
}

/** A name such as "iPhone" can be anyone, so each class asks on its own. */
export const rowsOf = (
  courseId: string,
  names: readonly OpenNameOfCourse[],
): OpenName[] =>
  names.flatMap((name) =>
    (name.isShared ? name.classes.map((cls) => [cls]) : [name.classes]).map(
      (classes) => ({
        ...name,
        classes,
        courseId,
        key: `${courseId} ${answerKey(name.name, classes[0]!.id)}`,
      }),
    ),
  );
