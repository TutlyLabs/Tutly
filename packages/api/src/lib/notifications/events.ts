import type { Transaction } from "../idempotency";
import type { GroupedEvent } from "./settings";

export interface Item {
  id: string;
  title: string;
  /** User ids, or everyone who studies the course. */
  recipients: readonly string[] | "course";
  /** False while the item cannot be opened yet. */
  ready: boolean;
  /** What to open, when that is not the item itself. */
  linkId?: string;
}

export interface Announcement {
  title: string;
  body: string;
  url: string;
}

interface EventDefinition {
  /** Items that no longer exist, or must not be announced, are left out. */
  load(
    tx: Transaction,
    ids: readonly string[],
    courseId: string,
  ): Promise<Item[]>;
  describe(items: readonly Item[], course: CourseName): Announcement;
}

interface CourseName {
  id: string;
  title: string;
}

const only = <T>(items: readonly T[]) => (items.length === 1 ? items[0] : null);

export const EVENTS: Record<GroupedEvent, EventDefinition> = {
  CLASS_CREATED: {
    async load(tx, ids, courseId) {
      const classes = await tx.class.findMany({
        where: { id: { in: [...ids] }, courseId },
        select: {
          id: true,
          title: true,
          classType: true,
          video: { select: { status: true } },
        },
      });
      return classes.map((cls) => ({
        id: cls.id,
        title: cls.title,
        recipients: "course",
        ready: cls.classType === "LIVE" || cls.video.status === "READY",
      }));
    },
    describe(items, course) {
      const one = only(items);
      return {
        title: one ? "New class" : `${items.length} new classes`,
        body: one ? `${one.title} in ${course.title}` : `In ${course.title}`,
        url: one
          ? `/courses/class?id=${course.id}&classId=${one.id}`
          : `/courses/detail?id=${course.id}`,
      };
    },
  },

  ASSIGNMENT_CREATED: {
    async load(tx, ids, courseId) {
      const assignments = await tx.attachment.findMany({
        where: {
          id: { in: [...ids] },
          attachmentType: "ASSIGNMENT",
          OR: [{ courseId }, { class: { courseId } }],
        },
        select: { id: true, title: true },
      });
      return assignments.map((assignment) => ({
        ...assignment,
        recipients: "course",
        ready: true,
      }));
    },
    describe(items, course) {
      const one = only(items);
      return {
        title: one ? "New assignment" : `${items.length} new assignments`,
        body: one ? `${one.title} in ${course.title}` : `In ${course.title}`,
        url: one ? `/assignments/detail?id=${one.id}` : "/assignments",
      };
    },
  },

  ASSIGNMENT_REVIEWED: {
    async load(tx, ids) {
      const submissions = await tx.submission.findMany({
        where: { id: { in: [...ids] }, points: { some: {} } },
        select: {
          id: true,
          assignment: { select: { id: true, title: true } },
          enrolledUser: { select: { user: { select: { id: true } } } },
        },
      });
      return submissions.map((submission) => ({
        id: submission.id,
        title: submission.assignment.title,
        linkId: submission.assignment.id,
        recipients: [submission.enrolledUser.user.id],
        ready: true,
      }));
    },
    // The score itself is left out: it would show on a locked phone.
    describe(items, course) {
      const one = only(items);
      return {
        title: one ? "Score published" : `${items.length} scores published`,
        body: one ? `${one.title} in ${course.title}` : `In ${course.title}`,
        url: one ? `/assignments/detail?id=${one.linkId}` : "/assignments",
      };
    },
  },

  ATTENDANCE_MISSED: {
    async load(tx, ids, courseId) {
      const classes = await tx.class.findMany({
        where: { id: { in: [...ids] }, courseId },
        select: {
          id: true,
          title: true,
          Attendence: {
            where: { attended: false },
            select: { user: { select: { id: true } } },
          },
        },
      });
      return classes.map((cls) => ({
        id: cls.id,
        title: cls.title,
        recipients: cls.Attendence.map(({ user }) => user.id),
        ready: true,
      }));
    },
    describe(items, course) {
      const one = only(items);
      return {
        title: one ? "Class missed" : `${items.length} classes missed`,
        body: one ? `${one.title} in ${course.title}` : `In ${course.title}`,
        url: `/courses/detail?id=${course.id}`,
      };
    },
  },
};
