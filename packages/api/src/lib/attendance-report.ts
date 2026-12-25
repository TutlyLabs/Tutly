import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";
import type {
  CoursePerson,
  Join,
  SettledName,
  Suggestion,
} from "@tutly/utils/attendance";
import { Prisma } from "@tutly/db/client";
import {
  isSharedName,
  matchReport,
  mergeJoins,
  minutesOf,
} from "@tutly/utils/attendance";

import type {
  AttendanceReport,
  PlaceName,
  SaveReport,
} from "../schemas/attendance";
import { attendanceReportSchema } from "../schemas/attendance";
import { withLock } from "./idempotency";

const DEFAULT_PRESENT_FROM = 40;

const toStored = ({ name, minutes, from, to }: Join) => ({
  ActualName: name,
  JoinTime: from,
  LeaveTime: to,
  Duration: minutes,
});

/** Earlier uploads kept the list one level deeper, the agent API other keys. */
function fromStored(data: readonly Prisma.JsonValue[]): Join[] {
  const text = (value: unknown) => (typeof value === "string" ? value : null);
  const moment = (value: unknown) => {
    const at = Date.parse(text(value) ?? "");
    return Number.isNaN(at) ? null : new Date(at).toISOString();
  };
  return data.flat().flatMap((entry) => {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry))
      return [];
    const minutes = Number(entry.Duration ?? entry.durationMinutes);
    if (!Number.isFinite(minutes)) return [];
    return [
      {
        name: text(entry.ActualName ?? entry.reportedName) ?? "",
        minutes,
        from: moment(entry.JoinTime ?? entry.joinTime),
        to: moment(entry.LeaveTime ?? entry.leaveTime),
      },
    ];
  });
}

type Tx = Parameters<Parameters<typeof withLock>[2]>[0];
type Data = readonly Prisma.JsonValue[];

/** What staff decided by hand. It is stronger than any report. */
const answerByHand = (data: Data = []) =>
  data.filter(
    (entry): entry is Prisma.JsonObject =>
      typeof entry === "object" && entry !== null && "SetBy" in entry,
  );

/** Decides who is present, in one place for uploads and corrections. */
const decide = (tx: Tx, classId: string, presentFrom: number) =>
  tx.$executeRaw`
    update "Attendance" a
    set attended = coalesce(
      (
        select (entry ->> 'Attended')::boolean from unnest(a.data) entry
        where entry ->> 'SetBy' is not null limit 1
      ),
      a."attendedDuration" >= ${presentFrom},
      a.attended
    )
    where a."classId" = ${classId}`;

const readReport = (value: unknown): AttendanceReport | null =>
  attendanceReportSchema.safeParse(value).data ?? null;

async function reportOf(tx: Tx, classId: string) {
  const { attendanceReport } = await tx.class.findUniqueOrThrow({
    where: { id: classId },
    select: { attendanceReport: true },
  });
  return readReport(attendanceReport);
}

const storeReport = (tx: Tx, classId: string, report: AttendanceReport) =>
  tx.class.update({
    where: { id: classId },
    data: { attendanceReport: report },
    select: { id: true },
  });

type OpenName = AttendanceReport["open"][number];

function mergeOpen(names: readonly OpenName[]): OpenName[] {
  const merged = new Map<string, OpenName>();
  for (const { name, joins } of names) {
    const key = name.toLowerCase();
    const known = merged.get(key);
    merged.set(key, {
      name: known?.name ?? name,
      joins: mergeJoins(known?.joins ?? [], joins),
    });
  }
  return [...merged.values()];
}

/**
 * Saves the report of one class. A name that is not in the course never stops
 * the others: it is kept with the class until staff place it.
 */
export function saveReport(
  db: Db,
  cls: { id: string; courseId: string },
  report: SaveReport,
  by: string,
  now = new Date(),
) {
  return withLock(db, ["attendance", cls.id], async (tx) => {
    const classId = cls.id;
    const existing = await tx.attendance.findMany({ where: { classId } });
    if (existing.length > 0 && report.ifUploaded === "REFUSE") {
      throw new TRPCError({
        code: "CONFLICT",
        message: `This class has attendance for ${existing.length} students. Replace it or add to it.`,
      });
    }
    const isAdding = report.ifUploaded === "ADD";
    const rowOf = new Map(existing.map((row) => [row.username, row]));

    const enrolled = await tx.enrolledUsers.findMany({
      where: {
        courseId: cls.courseId,
        username: { in: report.people.map(({ username }) => username) },
      },
      select: { username: true, user: { select: { role: true } } },
    });
    const roleOf = new Map(
      enrolled.map(({ username, user }) => [username, user.role]),
    );

    const joinsOf = new Map<string, Join[]>();
    const unknown: OpenName[] = [];
    for (const { username, joins } of report.people) {
      const role = roleOf.get(username);
      if (!role) unknown.push({ name: joins[0]?.name ?? username, joins });
      if (role !== "STUDENT") continue;
      const before = isAdding
        ? fromStored(rowOf.get(username)?.data ?? [])
        : [];
      const known = joinsOf.get(username) ?? before;
      joinsOf.set(username, mergeJoins(known, joins));
    }

    // A replaced report takes its minutes along, but not what staff decided.
    const decided = existing.filter(
      ({ username, data }) =>
        !isAdding && !joinsOf.has(username) && answerByHand(data).length > 0,
    );
    const rows = [
      ...[...joinsOf].map(([username, joins]) => ({
        username,
        attendedDuration: minutesOf(joins),
        joins: joins.map(toStored),
      })),
      ...decided.map(({ username }) => ({
        username,
        attendedDuration: null,
        joins: [],
      })),
    ].map(({ joins, ...row }) => {
      const before = rowOf.get(row.username);
      return {
        ...row,
        // The record stays the same one when a report is uploaded again.
        id: before?.id,
        createdAt: before?.createdAt,
        classId,
        data: [...joins, ...answerByHand(before?.data)],
      };
    });
    await tx.attendance.deleteMany({
      where: {
        classId,
        ...(isAdding ? { username: { in: [...joinsOf.keys()] } } : {}),
      },
    });
    await tx.attendance.createMany({ data: rows });
    await decide(tx, classId, report.presentFrom);

    const earlier = isAdding ? await reportOf(tx, classId) : null;
    const settled = [...(earlier?.settled ?? []), ...report.settled];
    const isSettled = new Set(settled.map(({ name }) => name.toLowerCase()));
    const open = mergeOpen([
      ...(earlier?.open ?? []).filter(
        ({ name }) => !isSettled.has(name.toLowerCase()),
      ),
      ...report.open,
      ...unknown,
    ]);
    const stored: AttendanceReport = {
      by,
      at: now.toISOString(),
      presentFrom: report.presentFrom,
      open,
      settled,
    };
    await storeReport(tx, classId, stored);

    const [saved, present] = await Promise.all([
      tx.attendance.count({ where: { classId } }),
      tx.attendance.count({ where: { classId, attended: true } }),
    ]);
    return {
      classId,
      saved,
      present,
      open: open.map(({ name, joins }) => ({
        name,
        minutes: minutesOf(joins),
      })),
    };
  });
}

/** For classes from before reports were kept. */
const emptyReport = (by: string, now: Date): AttendanceReport => ({
  by,
  at: now.toISOString(),
  presentFrom: DEFAULT_PRESENT_FROM,
  open: [],
  settled: [],
});

/**
 * One record makes a class look as if attendance was taken, and everyone else
 * absent. So corrections wait for the report.
 */
async function requireUploaded(tx: Tx, classId: string) {
  if ((await tx.attendance.count({ where: { classId } })) > 0) return;
  throw new TRPCError({
    code: "CONFLICT",
    message: "This class has no attendance yet. Upload the report first.",
  });
}

export async function requireStudentOf(
  db: Db,
  courseId: string,
  username: string,
) {
  const enrolled = await db.enrolledUsers.count({
    where: { courseId, username, user: { role: "STUDENT" } },
  });
  if (enrolled > 0) return;
  throw new TRPCError({
    code: "BAD_REQUEST",
    message: "This student is not enrolled in the course",
  });
}

/** Another number of minutes, without uploading the report again. */
export function setPresentFrom(
  db: Db,
  classId: string,
  presentFrom: number,
  by: string,
  now = new Date(),
) {
  return withLock(db, ["attendance", classId], async (tx) => {
    await requireUploaded(tx, classId);
    const report = (await reportOf(tx, classId)) ?? emptyReport(by, now);
    await storeReport(tx, classId, { ...report, presentFrom });
    await decide(tx, classId, presentFrom);
    const present = await tx.attendance.count({
      where: { classId, attended: true },
    });
    return { classId, presentFrom, present };
  });
}

/** `attended: null` takes the answer back, and the minutes count again. */
export function setAttended(
  db: Db,
  classId: string,
  username: string,
  attended: boolean | null,
  by: string,
  now = new Date(),
) {
  return withLock(db, ["attendance", classId], async (tx) => {
    await requireUploaded(tx, classId);
    const key = { username_classId: { username, classId } };
    const row = await tx.attendance.findUnique({ where: key });
    const joins = (row?.data ?? []).filter(
      (entry) => answerByHand([entry]).length === 0,
    ) as Prisma.InputJsonValue[];
    if (attended === null && (row?.attendedDuration ?? null) === null) {
      await tx.attendance.deleteMany({ where: { username, classId } });
      return { classId, username, attended: false };
    }
    const answer = { SetBy: by, SetAt: now.toISOString(), Attended: attended };
    const data = attended === null ? joins : [...joins, answer];
    await tx.attendance.upsert({
      where: key,
      create: { username, classId, data },
      update: { data },
    });
    const report = await reportOf(tx, classId);
    await decide(tx, classId, report?.presentFrom ?? DEFAULT_PRESENT_FROM);
    return tx.attendance.findUniqueOrThrow({
      where: key,
      select: { classId: true, username: true, attended: true },
    });
  });
}

interface OpenNameOfCourse {
  name: string;
  /** Anyone can have it, so it is placed for each class on its own. */
  isShared: boolean;
  classes: { id: string; title: string; heldAt: Date; minutes: number }[];
}

type SuggestedStudent = Suggestion & { name: string };

/** For staff to confirm; a name is never placed by itself. */
function suggestionsFor(
  names: readonly string[],
  people: readonly CoursePerson[],
  settled: readonly SettledName[],
) {
  const nameOf = new Map(people.map(({ username, name }) => [username, name]));
  const { placed, open } = matchReport(
    names.map((name) => ({ name, minutes: 0 })),
    people,
    settled,
  );
  const found = new Map<string, SuggestedStudent>();
  const add = (typed: string, { username, because }: Suggestion) => {
    const name = nameOf.get(username);
    if (name) found.set(typed, { username, name, because });
  };
  for (const { username, joins } of placed) {
    for (const { name } of joins)
      add(name, { username, because: "SETTLED_BEFORE" });
  }
  for (const { name, suggestion } of open)
    if (suggestion) add(name, suggestion);
  return found;
}

/** Names that nobody has placed yet, the most frequent ones first. */
export async function openNames(db: Db, courseId: string) {
  const [people, classes] = await Promise.all([
    peopleOf(db, courseId),
    db.class.findMany({
      where: { courseId, attendanceReport: { not: Prisma.AnyNull } },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      select: {
        id: true,
        title: true,
        startTime: true,
        createdAt: true,
        attendanceReport: true,
      },
    }),
  ]);
  const names = new Map<string, OpenNameOfCourse>();
  const settled: SettledName[] = [];
  for (const cls of classes) {
    const report = readReport(cls.attendanceReport);
    settled.push(...(report?.settled ?? []));
    for (const { name, joins } of report?.open ?? []) {
      const key = name.toLowerCase();
      const known = names.get(key) ?? {
        name,
        isShared: isSharedName(name),
        classes: [],
      };
      known.classes.push({
        id: cls.id,
        title: cls.title,
        heldAt: cls.startTime ?? cls.createdAt,
        minutes: minutesOf(joins),
      });
      names.set(key, known);
    }
  }
  const open = [...names.values()].sort(
    (a, b) => b.classes.length - a.classes.length,
  );
  const suggested = suggestionsFor(
    open.map(({ name }) => name),
    people,
    settled,
  );
  return open.map((entry) => ({
    ...entry,
    suggestion: suggested.get(entry.name) ?? null,
  }));
}

/**
 * Places an open name in every class that has it, or takes it off the list
 * when it is not a student. Returns the classes that changed.
 */
export async function placeName(
  db: Db,
  { courseId, name, username, classIds }: PlaceName,
) {
  if (username !== null && isSharedName(name) && !classIds) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Anyone can be "${name}". Choose the class it belongs to.`,
    });
  }
  if (username !== null) await requireStudentOf(db, courseId, username);
  const isIt = (open: { name: string }) =>
    open.name.toLowerCase() === name.toLowerCase();
  const candidates = await db.class.findMany({
    where: {
      courseId,
      attendanceReport: { not: Prisma.AnyNull },
      ...(classIds ? { id: { in: classIds } } : {}),
    },
    select: { id: true, attendanceReport: true },
  });
  const changed: string[] = [];
  for (const { id: classId, attendanceReport } of candidates) {
    if (!readReport(attendanceReport)?.open.some(isIt)) continue;
    await withLock(db, ["attendance", classId], async (tx) => {
      const report = await reportOf(tx, classId);
      const open = report?.open.find(isIt);
      if (!report || !open) return;
      await storeReport(tx, classId, {
        ...report,
        open: report.open.filter((other) => !isIt(other)),
        settled:
          username === null
            ? report.settled
            : [...report.settled, { name, username }],
      });
      changed.push(classId);
      if (username === null) return;

      const key = { username_classId: { username, classId } };
      const row = await tx.attendance.findUnique({ where: key });
      const joins = mergeJoins(fromStored(row?.data ?? []), open.joins);
      const record = {
        attendedDuration: minutesOf(joins),
        data: [...joins.map(toStored), ...answerByHand(row?.data)],
      };
      await tx.attendance.upsert({
        where: key,
        create: { username, classId, ...record },
        update: record,
      });
      await decide(tx, classId, report.presentFrom);
    });
  }
  return { classIds: changed };
}

export interface PersonOfCourse extends CoursePerson {
  id: string;
  image: string | null;
}

async function peopleOf(db: Db, courseId: string): Promise<PersonOfCourse[]> {
  const person = {
    id: true,
    username: true,
    name: true,
    email: true,
    image: true,
  } as const;
  const [enrolled, course] = await Promise.all([
    db.enrolledUsers.findMany({
      where: { courseId },
      distinct: ["username"],
      select: {
        user: { select: { ...person, role: true } },
      },
    }),
    db.course.findUniqueOrThrow({
      where: { id: courseId },
      select: {
        createdBy: { select: person },
        courseAdmins: { select: person },
      },
    }),
  ]);
  const people = new Map(
    [course.createdBy, ...course.courseAdmins].map((staff) => [
      staff.username,
      { ...staff, isStaff: true },
    ]),
  );
  for (const { user } of enrolled) {
    const { role, ...rest } = user;
    const isStaff = role !== "STUDENT";
    if (!people.has(rest.username))
      people.set(rest.username, { ...rest, isStaff });
  }
  return [...people.values()];
}

/** Everything the browser needs to read reports of a course by itself. */
export async function uploadContext(db: Db, courseId: string) {
  const [people, classes] = await Promise.all([
    peopleOf(db, courseId),
    db.class.findMany({
      where: { courseId },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: 500,
      select: {
        id: true,
        title: true,
        classType: true,
        startTime: true,
        createdAt: true,
        attendanceReport: true,
        _count: { select: { Attendence: true } },
      },
    }),
  ]);

  const reports = classes.map((cls) => readReport(cls.attendanceReport));
  const latest = reports
    .filter((report) => report !== null)
    .sort((a, b) => b.at.localeCompare(a.at))[0];
  const settled: SettledName[] = reports.flatMap(
    (report) => report?.settled ?? [],
  );
  return {
    people,
    settled,
    /** The number used last, as a start. */
    presentFrom: latest?.presentFrom ?? DEFAULT_PRESENT_FROM,
    classes: classes.map((cls, i) => ({
      id: cls.id,
      title: cls.title,
      heldAt: cls.startTime ?? cls.createdAt,
      hasTime: cls.classType === "LIVE" && cls.startTime !== null,
      /** Students with a record. None and no `report`: nobody uploaded yet. */
      recorded: cls._count.Attendence,
      report: reports[i]
        ? {
            by: reports[i].by,
            at: reports[i].at,
            presentFrom: reports[i].presentFrom,
            openNames: reports[i].open.length,
          }
        : null,
    })),
  };
}
