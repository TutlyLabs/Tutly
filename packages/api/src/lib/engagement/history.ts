import type { Db, PointEventKind } from "@tutly/db";
import { STUDY_BASES } from "@tutly/utils/engagement";

const FIXED_TITLES: Partial<Record<PointEventKind, string>> = {
  STUDY: "Study time",
  COMEBACK: "Welcome back",
  STAFF_ADJUSTMENT: "Correction by your teachers",
};

/** "How I earned this", newest first. */
export async function pointsHistory(
  db: Db,
  userId: string,
  { cursor, limit }: { cursor?: string; limit: number },
) {
  const rows = await db.pointEvent.findMany({
    where: { userId },
    orderBy: [{ day: "desc" }, { createdAt: "desc" }, { id: "desc" }],
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    take: limit + 1,
    select: {
      id: true,
      kind: true,
      refId: true,
      points: true,
      day: true,
      courseId: true,
      reason: true,
      basis: true,
    },
  });
  const items = rows.slice(0, limit);
  const idsOf = (...kinds: PointEventKind[]) =>
    items.flatMap((row) => (kinds.includes(row.kind) ? [row.refId] : []));
  const titles = await titlesOf(db, idsOf);
  return {
    items: items.map(({ refId, basis, ...row }) => ({
      ...row,
      restsOn: STUDY_BASES.find((known) => basis?.startsWith(known)) ?? null,
      title: FIXED_TITLES[row.kind] ?? titles.get(refId) ?? "No longer there",
    })),
    nextCursor: rows.length > limit ? (items.slice(-1)[0]?.id ?? null) : null,
  };
}

async function titlesOf(
  db: Db,
  idsOf: (...kinds: PointEventKind[]) => string[],
): Promise<Map<string, string>> {
  const select = { id: true, title: true } as const;
  const among = (ids: string[]) => ({ where: { id: { in: ids } }, select });
  const classes = idsOf("CLASS_ATTENDED");
  const work = idsOf("ASSIGNMENT_SUBMITTED", "ASSIGNMENT_QUALITY");
  const found = await Promise.all([
    classes.length > 0 ? db.class.findMany(among(classes)) : [],
    work.length > 0 ? db.attachment.findMany(among(work)) : [],
  ]);
  return new Map(found.flat().map(({ id, title }) => [id, title]));
}
