import type { Db } from "@tutly/db";
import type { BookMarkCategory } from "@tutly/db/browser";
import { Prisma } from "@tutly/db/client";

import type { SavedInput, SavedList } from "../schemas/saved";
import type { AuthedUser } from "./authorization";
import { readableCourses } from "./authorization";
import { placesOf } from "./saved-places";

/**
 * Notes and bookmarks of a person, one row for each thing. The name and the
 * course are empty when the person cannot read the course.
 */
const saved = (userId: string, courseIds: string[]) => Prisma.sql`
  own as (
    select coalesce(n."objectId", b."objectId") as "objectId",
      coalesce(n.category::text, b.category::text) as category,
      n.id as "noteId", b.id as "bookmarkId", b."createdAt" as "savedAt",
      greatest(n."updatedAt", b."createdAt") as at,
      coalesce(n.tags, '{}') as tags, n.description, n."descriptionJson"
    from (select * from "Notes" where "userId" = ${userId}) n
    full join (select * from "BookMarks" where "userId" = ${userId}) b
      on b."objectId" = n."objectId"
  ),
  saved as (
    select own.*, c.id as "courseId",
      case when c.id is not null then
        coalesce(k.title, a.title, d.title, d.description)
      end as title
    from own
    left join "Class" k on own.category = 'CLASS' and k.id = own."objectId"
    left join "Attachment" a
      on own.category = 'ASSIGNMENT' and a.id = own."objectId"
    left join "Class" ak on ak.id = a."classId"
    left join "Doubt" d on own.category = 'DOUBT' and d.id = own."objectId"
    left join "Course" c on c.id = any(${courseIds}::text[]) and c.id =
      coalesce(k."courseId", ak."courseId", a."courseId", d."courseId")
  )`;

const TABS = {
  all: Prisma.sql`true`,
  notes: Prisma.sql`"noteId" is not null`,
  bookmarks: Prisma.sql`"bookmarkId" is not null`,
};

/** Words of the note and names of its files, not the names of its format. */
const wordsIn = (path: string, between: string) => Prisma.sql`(
  select string_agg(found #>> '{}', ${between}) from jsonb_path_query(
    "descriptionJson", ${path}::jsonpath, '{}', true
  ) found
)`;

const matches = (search: string) => Prisma.sql`strpos(lower(concat_ws(
  ' ', title, array_to_string(tags, ' '), description,
  ${wordsIn("strict $.**.text", "")},
  ${wordsIn("strict $.**.attrs.name", " ")}
)), lower(${search})) > 0`;

interface Row {
  objectId: string;
  category: BookMarkCategory;
  noteId: string | null;
  savedAt: Date | null;
  total: number;
}

export async function savedList(
  db: Db,
  user: AuthedUser,
  { tab, courseId, tags, search, limit }: SavedInput,
): Promise<SavedList> {
  const readable = await db.course.findMany({
    where: readableCourses(user),
    select: { id: true, title: true },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
  });
  const from = saved(
    user.id,
    readable.map(({ id }) => id),
  );
  const listed = Prisma.join(
    [
      TABS[tab],
      ...(courseId ? [Prisma.sql`"courseId" = ${courseId}`] : []),
      ...(tags.length > 0 ? [Prisma.sql`tags @> ${tags}::text[]`] : []),
      ...(search ? [matches(search)] : []),
    ],
    " and ",
  );
  const [rows, [counts], tagCounts, inCourses] = await Promise.all([
    db.$queryRaw<Row[]>`
      with ${from}
      select "objectId", category, "noteId", "savedAt",
        (count(*) over ())::int as total
      from saved where ${listed}
      order by at desc, "objectId" limit ${limit}`,
    db.$queryRaw<SavedList["counts"][]>`
      with ${from}
      select count(*)::int as all, count("noteId")::int as notes,
        count("bookmarkId")::int as bookmarks
      from saved`,
    db.$queryRaw<SavedList["tags"]>`
      select tag, count(*)::int as count
      from "Notes", unnest(tags) tag where "userId" = ${user.id}
      group by tag order by count desc, tag`,
    db.$queryRaw<{ courseId: string }[]>`
      with ${from}
      select distinct "courseId" from saved where "courseId" is not null`,
  ]);

  const [places, notes, answers] = await Promise.all([
    placesOf(db, user, rows),
    db.notes.findMany({
      where: { id: { in: rows.flatMap(({ noteId }) => noteId ?? []) } },
      select: {
        id: true,
        description: true,
        descriptionJson: true,
        tags: true,
        updatedAt: true,
      },
    }),
    db.response.groupBy({
      by: ["doubtId"],
      where: { doubtId: { in: rows.map(({ objectId }) => objectId) } },
      _count: true,
    }),
  ]);
  const noteOf = new Map(notes.map(({ id, ...note }) => [id, note]));
  const answersOf = new Map(
    answers.map(({ doubtId, _count }) => [doubtId, _count]),
  );
  const seen = new Set(inCourses.map((one) => one.courseId));
  return {
    items: rows.map(({ objectId, category, noteId, savedAt }) => ({
      objectId,
      category,
      savedAt,
      place: places.get(objectId) ?? null,
      answers: category === "DOUBT" ? (answersOf.get(objectId) ?? 0) : null,
      note: noteId ? (noteOf.get(noteId) ?? null) : null,
    })),
    total: rows[0]?.total ?? 0,
    counts: counts!,
    courses: readable.filter(({ id }) => seen.has(id)),
    tags: tagCounts,
  };
}
