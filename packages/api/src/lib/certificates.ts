import { randomInt } from "node:crypto";

import type { Db } from "@tutly/db";
import { Prisma } from "@tutly/db/client";

import { isUniqueViolation } from "./idempotency";
import { assignmentsOf, getWorkByCourse } from "./points";

// Without letters that are easily taken for a digit or another letter.
const SIGNS = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const LENGTH = 8;

const newNumber = () =>
  Array.from({ length: LENGTH }, () => SIGNS[randomInt(SIGNS.length)]).join("");

/** `7F3K-92QD`, the way it stands on the paper. */
export const formatNumber = (number: string) =>
  `${number.slice(0, LENGTH / 2)}-${number.slice(LENGTH / 2)}`;

/** Reads a number as people type it. `null` when it cannot be one. */
export function parseNumber(typed: string): string | null {
  const number = typed
    .toUpperCase()
    .replace(/[\s-]/g, "")
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1");
  return number.length === LENGTH &&
    [...number].every((sign) => SIGNS.includes(sign))
    ? number
    : null;
}

export interface Progress {
  courseId: string;
  courseTitle: string;
  endDate: Date | null;
  assignmentsSubmitted: number;
  assignmentsMarked: number;
  totalAssignments: number;
  totalPoints: number;
}

/** How far a student is in each course they are enrolled in. */
export async function getProgress(
  db: Db,
  {
    username,
    organizationId,
  }: { username: string; organizationId: string | null },
): Promise<Progress[]> {
  const enrolments = await db.enrolledUsers.findMany({
    where: { username, courseId: { not: null }, user: { organizationId } },
    select: { course: { select: { id: true, title: true, endDate: true } } },
    orderBy: { createdAt: "desc" },
  });
  const courses = enrolments.flatMap(({ course }) => course ?? []);
  const [totalsOf, assignments] = await Promise.all([
    getWorkByCourse(db, Prisma.sql`e.username = ${username}`),
    db.attachment.findMany({
      where: assignmentsOf(courses.map((course) => course.id)),
      select: { courseId: true, class: { select: { courseId: true } } },
    }),
  ]);
  return courses.map(({ id, title, endDate }) => {
    const totals = totalsOf(id);
    return {
      courseId: id,
      courseTitle: title,
      endDate,
      assignmentsSubmitted: totals.assignments,
      assignmentsMarked: totals.evaluatedAssignments,
      totalAssignments: assignments.filter(
        (each) => each.courseId === id || each.class?.courseId === id,
      ).length,
      totalPoints: totals.points,
    };
  });
}

/** What is still missing for a certificate; `null` when nothing is. */
export function certificateWaitsFor(
  progress: Progress,
  now: Date,
): "ASSIGNMENTS" | "COURSE_END" | null {
  const { assignmentsSubmitted, totalAssignments, endDate } = progress;
  if (totalAssignments === 0 || assignmentsSubmitted < totalAssignments)
    return "ASSIGNMENTS";
  return endDate && endDate > now ? "COURSE_END" : null;
}

/** The day the last assignment was handed in for the first time. */
async function finishedAt(db: Db, username: string, courseId: string) {
  const first = await db.submission.groupBy({
    by: ["attachmentId"],
    where: {
      status: "SUBMITTED",
      enrolledUser: { username, courseId },
      assignment: assignmentsOf([courseId]),
    },
    _min: { submissionDate: true },
  });
  const days = first.map(({ _min }) => _min.submissionDate?.getTime() ?? 0);
  return new Date(Math.max(...days));
}

export interface Student {
  id: string;
  name: string;
  username: string;
  college: string | null;
  /** Whom the college has sign, instead of the instructor. */
  signer: string | null;
}

export const findCertificate = (db: Db, userId: string, courseId: string) =>
  db.certificate.findUnique({
    where: { userId_courseId: { userId, courseId } },
  });

/** Writes the certificate down. */
export async function issueCertificate(
  db: Db,
  student: Student,
  progress: Progress,
) {
  const { courseId } = progress;
  const [course, finished] = await Promise.all([
    db.course.findUniqueOrThrow({
      where: { id: courseId },
      select: {
        createdBy: { select: { name: true } },
        _count: { select: { classes: true } },
      },
    }),
    finishedAt(db, student.username, courseId),
  ]);
  try {
    return await db.certificate.create({
      data: {
        number: newNumber(),
        userId: student.id,
        courseId,
        studentName: student.name,
        courseTitle: progress.courseTitle,
        college: student.college,
        instructor: course.createdBy.name,
        signer: student.signer,
        classes: course._count.classes,
        assignments: progress.totalAssignments,
        allMarked: progress.assignmentsMarked >= progress.totalAssignments,
        finishedAt: finished,
      },
    });
  } catch (error) {
    // A second tap was faster.
    const existing =
      isUniqueViolation(error) &&
      (await findCertificate(db, student.id, courseId));
    if (!existing) throw error;
    return existing;
  }
}

/** The valid certificates of a person, for their profile. */
export async function getCertificates(db: Db, userId: string) {
  const certificates = await db.certificate.findMany({
    where: { userId, takenBackAt: null },
    select: { number: true, courseTitle: true, finishedAt: true },
    orderBy: { finishedAt: "desc" },
  });
  return certificates.map((certificate) => ({
    ...certificate,
    number: formatNumber(certificate.number),
  }));
}

/** The words on the paper, and nothing that is not on it. */
export function toPaper({
  number,
  studentName,
  courseTitle,
  college,
  instructor,
  signer,
  classes,
  assignments,
  allMarked,
  finishedAt: finished,
}: Prisma.CertificateGetPayload<object>) {
  return {
    number: formatNumber(number),
    studentName,
    courseTitle,
    college,
    instructor,
    signer,
    classes,
    assignments,
    allMarked,
    finishedAt: finished,
  };
}

export const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => `${[...part][0]?.toUpperCase()}.`)
    .join(" ");
