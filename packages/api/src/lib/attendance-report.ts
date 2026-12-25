import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";
import type { Prisma } from "@tutly/db/browser";
import type { Join, SettledName } from "@tutly/utils/attendance";
import { mergeJoins, minutesOf } from "@tutly/utils/attendance";

import type { AttendanceReport, SaveReport } from "../schemas/attendance";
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

const readReport = (value: unknown): AttendanceReport | null =>
  attendanceReportSchema.safeParse(value).data ?? null;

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

    const rows = [...joinsOf].map(([username, joins]) => ({
      // The record stays the same one when a report is uploaded again.
      id: rowOf.get(username)?.id,
      createdAt: rowOf.get(username)?.createdAt,
      classId,
      username,
      attendedDuration: minutesOf(joins),
      data: joins.map(toStored),
    }));
    await tx.attendance.deleteMany({
      where: {
        classId,
        ...(isAdding ? { username: { in: [...joinsOf.keys()] } } : {}),
      },
    });
    await tx.attendance.createMany({ data: rows });
    // One line for the whole class, so also for rows of an earlier report.
    await tx.$executeRaw`
      update "Attendance"
      set attended = "attendedDuration" >= ${report.presentFrom}
      where "classId" = ${classId} and "attendedDuration" is not null`;

    const { attendanceReport } = await tx.class.findUniqueOrThrow({
      where: { id: classId },
      select: { attendanceReport: true },
    });
    const earlier = isAdding ? readReport(attendanceReport) : null;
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
    await tx.class.update({
      where: { id: classId },
      data: { attendanceReport: stored },
      select: { id: true },
    });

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

/** Everything the browser needs to read reports of a course by itself. */
export async function uploadContext(db: Db, courseId: string) {
  const [enrolled, course, classes] = await Promise.all([
    db.enrolledUsers.findMany({
      where: { courseId },
      distinct: ["username"],
      select: {
        user: {
          select: { username: true, name: true, email: true, role: true },
        },
      },
    }),
    db.course.findUniqueOrThrow({
      where: { id: courseId },
      select: {
        createdBy: { select: { username: true, name: true, email: true } },
        courseAdmins: { select: { username: true, name: true, email: true } },
      },
    }),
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

  const people = new Map(
    [course.createdBy, ...course.courseAdmins].map((person) => [
      person.username,
      { ...person, isStaff: true },
    ]),
  );
  for (const { user } of enrolled) {
    const { role, ...person } = user;
    const isStaff = role !== "STUDENT";
    if (!people.has(person.username))
      people.set(person.username, { ...person, isStaff });
  }

  const reports = classes.map((cls) => readReport(cls.attendanceReport));
  const latest = reports
    .filter((report) => report !== null)
    .sort((a, b) => b.at.localeCompare(a.at))[0];
  const settled: SettledName[] = reports.flatMap(
    (report) => report?.settled ?? [],
  );
  return {
    people: [...people.values()],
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
