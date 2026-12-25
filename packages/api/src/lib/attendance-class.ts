import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";
import { Prisma } from "@tutly/db/client";

import type { AttendanceClass } from "../schemas/attendance";
import type { RosterScope } from "./attendance";
import { withLock } from "./idempotency";
import { hasRecording } from "./recording";

/** `sent`: when a student was told about the recording of this class. */
const studentsCte = ({ classId, courseId, mentorUsername }: RosterScope) =>
  Prisma.sql`
    students as (
      select u.id, coalesce(r.attended, false) as present,
        not coalesce(r.attended, false) and coalesce(r."attendedDuration", 0) > 0
          as early,
        (
          select max(n."createdAt") from "Notification" n
          where n."intendedForId" = u.id
            and n."eventType" = 'ATTENDANCE_MISSED'
            and n."causedObjects"->>'classId' = ${classId}
        ) as sent
      from "User" u
      left join "Attendance" r
        on r.username = u.username and r."classId" = ${classId}
      where u.role = 'STUDENT' and u.username in (
        select username from "EnrolledUsers"
        where "courseId" = ${courseId}
          ${
            mentorUsername
              ? Prisma.sql`and "mentorUsername" = ${mentorUsername}`
              : Prisma.empty
          }
      )
    )`;

export async function attendanceClass(
  db: Db,
  scope: RosterScope,
): Promise<AttendanceClass> {
  const { classId } = scope;
  const [cls, [counts], [place]] = await Promise.all([
    db.class.findUniqueOrThrow({
      where: { id: classId },
      select: {
        id: true,
        title: true,
        classType: true,
        startTime: true,
        createdAt: true,
        meetingUrl: true,
        course: { select: { id: true, title: true } },
        video: {
          select: {
            videoType: true,
            videoLink: true,
            hlsPlaylistUrl: true,
            status: true,
          },
        },
      },
    }),
    db.$queryRaw<
      {
        students: number;
        present: number;
        early: number;
        unsent: number;
        sentAt: Date | null;
      }[]
    >`
      with ${studentsCte(scope)}
      select count(*)::int as students,
        (count(*) filter (where present))::int as present,
        (count(*) filter (where early))::int as early,
        (count(*) filter (
          where not present and not early and sent is null
        ))::int as unsent,
        max(sent) as "sentAt"
      from students`,
    db.$queryRaw<
      {
        number: number;
        isTaken: boolean;
        at: string | null;
        presentFrom: number | null;
        openNames: number;
        username: string | null;
        name: string | null;
        image: string | null;
      }[]
    >`
      select (
          select count(*)::int from "Class" o
          where o."courseId" = k."courseId" and
            (coalesce(o."startTime", o."createdAt"), o.id)
              <= (coalesce(k."startTime", k."createdAt"), k.id)
        ) as number,
        exists (select 1 from "Attendance" a where a."classId" = k.id)
          as "isTaken",
        k."attendanceReport"->>'at' as at,
        (k."attendanceReport"->>'presentFrom')::int as "presentFrom",
        coalesce(jsonb_array_length(k."attendanceReport"->'open'), 0)
          as "openNames",
        coalesce(u.username, k."attendanceReport"->>'by') as username,
        u.name, u.image
      from "Class" k
      left join "User" u on u.username = k."attendanceReport"->>'by'
      where k.id = ${classId}`,
  ]);
  const { number, isTaken, at, presentFrom, openNames, username } = place!;
  return {
    id: cls.id,
    title: cls.title,
    number,
    heldAt: cls.startTime ?? cls.createdAt,
    hasTime: cls.classType === "LIVE" && cls.startTime !== null,
    course: cls.course!,
    students: counts!.students,
    present: counts!.present,
    early: counts!.early,
    isTaken,
    report:
      at !== null && presentFrom !== null && username !== null
        ? {
            by: {
              username,
              name: place!.name ?? username,
              image: place!.image,
            },
            at,
            presentFrom,
            openNames,
          }
        : null,
    hasRecording: hasRecording(cls, cls.video),
    canSendTo: isTaken ? counts!.unsent : 0,
    recordingSentAt: counts!.sentAt,
  };
}

/** Tells everyone who was not there, and nobody twice. */
export async function sendRecording(
  db: Db,
  scope: RosterScope,
  sender: { id: string; name: string },
  now = new Date(),
) {
  const cls = await attendanceClass(db, scope);
  const reason = !cls.isTaken
    ? "Nobody knows yet who was missing. Upload the report first."
    : !cls.hasRecording
      ? "This class has no recording yet."
      : null;
  if (reason) throw new TRPCError({ code: "CONFLICT", message: reason });

  const sent = await withLock(
    db,
    ["send-recording", scope.classId],
    async (tx) => {
      const students = await tx.$queryRaw<{ id: string }[]>`
        with ${studentsCte(scope)}
        select id from students
        where not present and not early and sent is null`;
      await tx.notification.createMany({
        data: students.map(({ id }) => ({
          intendedForId: id,
          causedById: sender.id,
          eventType: "ATTENDANCE_MISSED" as const,
          mediumSent: "NOTIFICATION" as const,
          message: `${sender.name} sent you the recording of ${cls.title}`,
          causedObjects: { classId: cls.id, courseId: cls.course.id },
          customLink: `/courses/class?id=${cls.course.id}&classId=${cls.id}`,
          createdAt: now,
        })),
      });
      return students.length;
    },
  );
  return { sent, sentAt: sent > 0 ? now : cls.recordingSentAt };
}
