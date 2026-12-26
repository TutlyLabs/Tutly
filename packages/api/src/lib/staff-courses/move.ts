import { TRPCError } from "@trpc/server";

import type { Db, Prisma } from "@tutly/db";
import { folderTitle } from "@tutly/utils/titles";

import type { MoveClasses } from "../../schemas/staff-courses";
import { numbersOf } from "../class-numbers";

const sameWeek = (a: string, b: string) =>
  folderTitle(a).toLowerCase() === folderTitle(b).toLowerCase();

const foldersOf = (tx: Prisma.TransactionClient, courseId: string) =>
  tx.folder.findMany({
    where: { Class: { some: { courseId } } },
    select: { id: true, title: true },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
  });

/**
 * Puts classes into a week, in other batches too: there it takes the classes
 * with the same numbers and the week with the same title. A week that has no
 * class any more goes away. The caller must be able to manage every course.
 */
export async function moveClasses(
  db: Db,
  { courseId, classIds, to, alsoIn }: MoveClasses,
) {
  const numbers = await numbersOf(db, courseId);
  if (classIds.some((id) => !numbers.has(id))) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Class not found" });
  }
  const chosen = new Set(classIds.map((id) => numbers.get(id)));
  const others = await Promise.all(
    alsoIn
      .filter((id) => id !== courseId)
      .map(async (id) => ({
        courseId: id,
        classIds: [...(await numbersOf(db, id))].flatMap(([classId, number]) =>
          number !== null && chosen.has(number) ? [classId] : [],
        ),
      })),
  );

  return db.$transaction(async (tx) => {
    const own = await foldersOf(tx, courseId);
    const target =
      "folderId" in to ? own.find(({ id }) => id === to.folderId) : undefined;
    if ("folderId" in to && !target) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Week not found" });
    }
    const title = target?.title ?? ("title" in to ? to.title : "");

    let moved = 0;
    for (const batch of [{ courseId, classIds }, ...others]) {
      if (batch.classIds.length === 0) continue;
      const folders =
        batch.courseId === courseId ? own : await foldersOf(tx, batch.courseId);
      const known = folders.find((folder) => sameWeek(folder.title, title));
      const folder =
        (batch.courseId === courseId && target) ||
        known ||
        (await tx.folder.create({ data: { title }, select: { id: true } }));
      const { count } = await tx.class.updateMany({
        where: { courseId: batch.courseId, id: { in: batch.classIds } },
        data: { folderId: folder.id },
      });
      moved += count;
      await tx.folder.deleteMany({
        where: { id: { in: folders.map(({ id }) => id) }, Class: { none: {} } },
      });
    }
    return { moved };
  });
}
