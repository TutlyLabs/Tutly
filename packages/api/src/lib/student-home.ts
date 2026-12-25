import type { Db } from "@tutly/db";

const DAY = 24 * 60 * 60 * 1000;
/** A class stays on the banner this long after everything is handed in. */
const FRESH_CLASS_DAYS = 3;
/** Older marks are no news, and older missed work is on its own page. */
const MARK_DAYS = 30;
const MISSED_DAYS = 14;
const ROWS = 3;

const PERSON = { id: true, username: true, name: true, image: true } as const;

/** Everything the home page of a student shows. */
export async function getStudentHome(
  db: Db,
  username: string,
  now = new Date(),
) {
  const enrolments = await db.enrolledUsers.findMany({
    where: { username, courseId: { not: null } },
    select: {
      createdAt: true,
      course: {
        select: { id: true, title: true, createdBy: { select: PERSON } },
      },
    },
    orderBy: { createdAt: "desc" },
  });
  const courses = new Map(
    enrolments.flatMap(({ course, createdAt }) =>
      course ? [[course.id, { ...course, joinedAt: createdAt }] as const] : [],
    ),
  );
  const newest = [...courses.values()][0];
  if (!newest) return { banner: { kind: "no-course" as const } };

  const courseId = { in: [...courses.keys()] };
  const [classRows, workRows, graded] = await Promise.all([
    db.class.findMany({
      where: { courseId },
      select: {
        id: true,
        title: true,
        courseId: true,
        classType: true,
        startTime: true,
        endTime: true,
        createdAt: true,
        video: {
          select: { videoLink: true, hlsPlaylistUrl: true, status: true },
        },
      },
    }),
    db.attachment.findMany({
      where: { courseId, attachmentType: "ASSIGNMENT" },
      select: {
        id: true,
        title: true,
        dueDate: true,
        classId: true,
        courseId: true,
        submissions: {
          where: { enrolledUser: { username } },
          select: { status: true },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    db.submission.findMany({
      where: {
        enrolledUser: { username },
        status: "SUBMITTED",
        assignment: { courseId },
        points: { some: {} },
      },
      select: {
        overallFeedback: true,
        assignment: { select: { id: true, title: true, classId: true } },
        points: {
          select: {
            feedback: true,
            score: true,
            maxScore: true,
            source: true,
            updatedAt: true,
          },
        },
        review: { select: { reviewer: { select: PERSON } } },
        enrolledUser: { select: { mentor: { select: PERSON } } },
      },
      orderBy: { updatedAt: "desc" },
      take: 5,
    }),
  ]);

  const { past, nextClassAt } = orderClasses(classRows, now);
  const numberOf = new Map(past.map((item) => [item.id, item.number]));
  const courseOf = (id: string | null) => {
    const { id: courseId, title } = courses.get(id ?? "") ?? newest;
    return { id: courseId, title };
  };

  const work = workRows.map(({ submissions, classId, ...item }) => ({
    ...item,
    classId,
    classNumber: numberOf.get(classId ?? "") ?? null,
    started: submissions.length > 0,
    done: submissions.some(({ status }) => status === "SUBMITTED"),
  }));
  const open = sortOpenWork(
    work.filter((item) => !item.done),
    now,
  );
  const recent = open.filter(
    ({ dueDate }) =>
      !dueDate || now.getTime() - dueDate.getTime() < MISSED_DAYS * DAY,
  );

  const [latest, ...earlier] = past;
  const mark = latestMark(graded, now);
  return {
    banner: latest ? classBanner() : emptyBanner(newest),
    severalCourses: courses.size > 1,
    work: { open: open.length, total: work.length },
    toHandIn: (recent.length > 0 ? recent : open).slice(0, ROWS).map(row),
    classes: earlier.slice(0, ROWS).map((item) => ({
      id: item.id,
      title: item.title,
      number: item.number,
      date: item.date,
      recorded: item.recorded,
      course: courseOf(item.courseId),
    })),
    mark: mark && {
      ...mark,
      classNumber: numberOf.get(mark.assignment.classId ?? "") ?? null,
    },
  };

  function row(item: (typeof work)[number]) {
    return {
      id: item.id,
      title: item.title,
      dueDate: item.dueDate,
      started: item.started,
      classNumber: item.classNumber,
      course: courseOf(item.courseId),
    };
  }

  function emptyBanner(course: NonNullable<typeof newest>) {
    return {
      kind: "no-class" as const,
      course: courseOf(course.id),
      teacher: course.createdBy,
      joinedAt: course.joinedAt,
      nextClassAt,
    };
  }

  function classBanner() {
    const current = latest!;
    const inCourse = work.filter((item) => item.courseId === current.courseId);
    const forClass = open.find((item) => item.classId === current.id);
    const settled =
      work.length > 0 &&
      open.length === 0 &&
      !current.live &&
      now.getTime() - current.date.getTime() > FRESH_CLASS_DAYS * DAY;
    return {
      kind: settled ? ("all-done" as const) : ("class" as const),
      course: courseOf(current.courseId),
      teacher: (courses.get(current.courseId ?? "") ?? newest!).createdBy,
      class: current,
      progress: {
        done: inCourse.filter((item) => item.done).length,
        total: inCourse.length,
      },
      work: forClass ? row(forClass) : null,
      nextClassAt,
    };
  }
}

interface ClassRow {
  id: string;
  title: string;
  courseId: string | null;
  classType: "LIVE" | "RECORDED";
  startTime: Date | null;
  endTime: Date | null;
  createdAt: Date;
  video: {
    videoLink: string | null;
    hlsPlaylistUrl: string | null;
    status: string;
  };
}

/** Past classes, newest first and numbered per course, a running one on top. */
export function orderClasses(rows: ClassRow[], now: Date) {
  const dated = rows
    .map(({ video, startTime, endTime, createdAt, classType, ...item }) => {
      const recorded = classType === "RECORDED";
      const date = (!recorded && startTime) || createdAt;
      return {
        ...item,
        recorded,
        date,
        live: !recorded && !!startTime && !!endTime && now <= endTime,
        hasVideo:
          video.status === "READY" &&
          Boolean(video.videoLink ?? video.hlsPlaylistUrl),
      };
    })
    .sort((a, b) => a.date.getTime() - b.date.getTime());

  const counts = new Map<string | null, number>();
  const past = dated
    .filter((item) => item.date <= now)
    .map((item) => {
      const number = (counts.get(item.courseId) ?? 0) + 1;
      counts.set(item.courseId, number);
      return { ...item, number };
    })
    .reverse()
    .sort((a, b) => Number(b.live) - Number(a.live));
  const next = dated.find((item) => !item.recorded && item.date > now);
  return { past, nextClassAt: next?.date ?? null };
}

/** Coming dates first, then what was just missed. Without dates: newest first. */
export function sortOpenWork<T extends { dueDate: Date | null }>(
  newestFirst: T[],
  now: Date,
): T[] {
  const rank = ({ dueDate }: T) =>
    !dueDate ? 2 : dueDate.getTime() >= now.getTime() ? 0 : 1;
  return [...newestFirst].sort((a, b) => {
    const byRank = rank(a) - rank(b);
    if (byRank !== 0 || !a.dueDate || !b.dueDate) return byRank;
    const byDate = a.dueDate.getTime() - b.dueDate.getTime();
    return rank(a) === 0 ? byDate : -byDate;
  });
}

interface Person {
  id: string;
  username: string;
  name: string;
  image: string | null;
}

interface Graded {
  overallFeedback: string | null;
  assignment: { id: string; title: string; classId: string | null };
  points: {
    feedback: string | null;
    score: number;
    maxScore: number | null;
    source: string | null;
    updatedAt: Date;
  }[];
  review: { reviewer: Person | null } | null;
  enrolledUser: { mentor: Person | null };
}

const BY_TESTS = "runner-orchestrator";

/** The newest mark of the last weeks, with the words that came with it. */
export function latestMark(graded: Graded[], now: Date) {
  const [latest] = graded
    .map((item) => ({
      item,
      at: Math.max(...item.points.map((point) => point.updatedAt.getTime())),
    }))
    .filter(({ at }) => now.getTime() - at < MARK_DAYS * DAY)
    .sort((a, b) => b.at - a.at);
  if (!latest) return null;

  const { assignment, points, overallFeedback, review, enrolledUser } =
    latest.item;
  const onlyTests = points.every(({ source }) => source === BY_TESTS);
  const { mentor } = enrolledUser;
  const by = review?.reviewer ?? (onlyTests ? null : mentor);
  const words = [overallFeedback, ...points.map((point) => point.feedback)];
  const limits = points.map((point) => point.maxScore);

  return {
    assignment,
    at: new Date(latest.at),
    text: words.map((text) => text?.trim()).find(Boolean) ?? null,
    score: points.reduce((sum, point) => sum + point.score, 0),
    maxScore: limits.every((max) => max !== null)
      ? limits.reduce((sum, max) => sum + max, 0)
      : null,
    by: by && {
      id: by.id,
      name: by.name,
      image: by.image,
      isMentor: by.username === mentor?.username,
    },
  };
}
