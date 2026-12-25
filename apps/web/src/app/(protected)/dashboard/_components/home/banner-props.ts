import { dayName, timeOfDay } from "@/lib/when";
import type { RouterOutputs } from "@/trpc/react";

import type { BannerProps } from "./Banner";

type Banner = RouterOutputs["home"]["student"]["banner"];

const NUMBERED =
  /\b(class|day|week|lecture|session|module|unit)\s*[-#:]?\s*\d/i;

const dateAndTime = (date: Date, now: Date) =>
  `${dayName(date, now)}, ${timeOfDay(date)}`;

export function bannerProps(
  banner: Banner,
  college: string | undefined,
  now = new Date(),
): BannerProps {
  if (banner.kind === "no-course") {
    return {
      course: "Welcome to Tutly",
      eyebrow: college,
      title: "You are not in a course yet",
      lead: "Your college adds you to courses. Until then, the playground is open.",
      action: { label: "Open a playground", href: "/playgrounds" },
    };
  }

  const { course, teacher, nextClassAt } = banner;
  const coursePage = `/courses/detail?id=${course.id}`;
  if (banner.kind === "no-class") {
    const joined = dayName(banner.joinedAt, now);
    return {
      course: course.title,
      eyebrow: `You joined ${/^\d/.test(joined) ? "on " : ""}${joined}`,
      title: nextClassAt
        ? "Your first class is coming"
        : "Your first class is not up yet",
      lead: nextClassAt
        ? `It starts ${dateAndTime(nextClassAt, now)}.`
        : `${teacher.name} has not added a class. It shows here as soon as it is in.`,
      action: { label: "See the course", href: coursePage },
    };
  }

  const { number, title, live, recorded, hasVideo, date, id } = banner.class;
  const classPage = `/courses/class?id=${course.id}&classId=${id}`;
  const shared = {
    course: course.title,
    photoIndex: number - 1,
    eyebrow: NUMBERED.test(title) ? undefined : `Class ${number}`,
  };
  if (banner.kind === "all-done") {
    return {
      ...shared,
      title: "Everything is handed in",
      lead: nextClassAt
        ? `The next class is ${dateAndTime(nextClassAt, now)}.`
        : "New classes and assignments show here.",
      action: {
        label: hasVideo ? "Go over the last class" : "Open the last class",
        href: classPage,
        play: hasVideo,
      },
    };
  }

  const { work, progress } = banner;
  const day = dayName(date, now);
  return {
    ...shared,
    title,
    teacher,
    when: live ? "Live now" : `${recorded ? "Recorded" : "Live"} ${day}`,
    progress,
    action: live
      ? { label: "Join class", href: classPage }
      : {
          label: hasVideo ? "Watch class" : "Open class",
          href: classPage,
          play: hasVideo,
        },
    next: work
      ? {
          title: work.title,
          detail: work.dueDate
            ? `${work.dueDate < now ? "Was due" : "Due"} ${dateAndTime(work.dueDate, now)}`
            : work.started
              ? "Started, not handed in"
              : "Not handed in yet",
          href: `/assignments/detail?id=${work.id}`,
        }
      : { title: "Nothing to hand in for this class" },
  };
}
