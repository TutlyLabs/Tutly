import type { Outline } from "@/components/learn/ClassRow";
import { classHref, markWords } from "@/components/learn/ClassRow";
import { capital, dayName, dueWords, timeOfDay } from "@/lib/when";
import type { RouterOutputs } from "@/trpc/react";
import { classTitle, numberInTitle } from "@tutly/utils/titles";

export type Notice = RouterOutputs["notifications"]["feed"]["items"][number];

export interface NoticeWords {
  /** The sentence. What stands out is bold. */
  text: { words: string; strong?: boolean }[];
  /** Facts below it, set apart by dots. */
  facts: string[];
  quote: string | null;
  href: string | null;
  /** The thing to do. "Reply" writes in the row, all others lead somewhere. */
  action: "Reply" | "Watch" | "Start" | "Continue" | "Open" | null;
}

const list = new Intl.ListFormat("en-GB", { type: "conjunction" });
/** "Closures and Loops", "Closures, Loops and 2 more" */
function names(titles: string[], count: number, shown = 2) {
  const first = titles.slice(0, shown);
  const more = count - first.length;
  return list.format(more > 0 ? [...first, `${more} more`] : first);
}

/** "Classes 50, 51 and 52" when none has a name, otherwise the names. */
function classNames(titles: string[], count: number) {
  const numbers = titles.flatMap((title) => numberInTitle(title) ?? []);
  if (numbers.length < titles.length) {
    return names(titles.map(classTitle), count);
  }
  const inOrder = numbers.sort((a, b) => a - b).map(String);
  return `Classes ${names(inOrder, count, count > 3 ? 2 : 3)}`;
}

/** "Due tomorrow, 6:00 pm", "Due Friday, 6:00 pm" */
function whenDue(dueDate: Date) {
  const { day, detail } = dueWords(dueDate);
  if (day.startsWith("Was")) return day;
  const inside = /^To/.test(day) ? day.toLowerCase() : day;
  return `Due ${inside}, ${detail}`;
}

const strong = (words: string) => ({ words, strong: true });
const plain = (words: string) => ({ words });

const courseHref = (course: Outline["course"] | Notice["course"]) =>
  course ? `/courses/detail?id=${course.id}` : "/courses";

/** Only places inside Tutly, or a proper address. */
export function safeHref(url: string | null) {
  if (!url) return null;
  if (/^\/(?![/\\])/.test(url)) return url;
  return /^https:\/\//i.test(url) ? url : null;
}

export function noticeWords(
  { content, count, person, course }: Notice,
  /** Names the course, for somebody with more than one. */
  showCourse: boolean,
): NoticeWords {
  const inCourse = showCourse && course ? [course.title] : [];

  switch (content.kind) {
    case "message":
    case "mention": {
      const { groupId, group, quote, canReply } = content;
      const from = strong(person?.name ?? "Somebody");
      const once = count === 1;
      const text =
        content.kind === "message"
          ? [from, plain(once ? "wrote to you" : `sent you ${count} messages`)]
          : once
            ? [from, plain("mentioned you in"), strong(group)]
            : [plain(`You were mentioned ${count} times in`), strong(group)];
      return {
        text,
        facts: [],
        quote,
        href: `/community?g=${groupId}`,
        action: canReply ? "Reply" : "Open",
      };
    }
    case "class":
    case "missed":
    case "recording": {
      const [first] = content.classes;
      const one = count === 1 && first;
      const what = strong(
        one
          ? classTitle(first.title)
          : `${count} ${content.kind === "recording" ? "recordings" : content.kind === "class" ? "new classes" : "classes"}`,
      );
      const text = {
        class: one ? [plain("New class:"), what] : [what],
        missed: [plain("You missed"), what],
        recording: [
          strong(person?.name ?? "Your mentor"),
          plain(one ? "sent you the recording of" : "sent you"),
          what,
        ],
      }[content.kind];
      const canWatch = content.classes.some((cls) => cls.hasRecording);
      const number =
        one && first.number && numberInTitle(first.title) === null
          ? [`Class ${first.number}`]
          : [];
      return {
        text,
        facts: [
          ...(one
            ? number
            : [
                classNames(
                  content.classes.map((c) => c.title),
                  count,
                ),
              ]),
          ...(one && content.kind === "missed" && canWatch
            ? ["The recording is up"]
            : []),
          ...inCourse,
        ],
        quote: null,
        href:
          one && course ? classHref(course.id, first.id) : courseHref(course),
        action: one && canWatch ? "Watch" : "Open",
      };
    }
    case "assignment": {
      const [first] = content.work;
      if (count > 1 || !first) {
        return {
          text: [strong(`${count} new assignments`)],
          facts: [
            names(
              content.work.map((item) => item.title),
              count,
            ),
            ...inCourse,
          ],
          quote: null,
          href: "/assignments",
          action: "Open",
        };
      }
      const { title, dueDate, status } = first;
      return {
        text: [plain("New assignment:"), strong(title)],
        facts: [
          ...(status.kind === "todo" && dueDate ? [whenDue(dueDate)] : []),
          ...(status.kind === "waiting" ? ["Handed in"] : []),
          ...(status.kind === "marked"
            ? [markWords(status.score, status.maxScore)]
            : []),
          ...inCourse,
        ],
        quote: null,
        href: `/assignments/detail?id=${first.id}`,
        action:
          status.kind !== "todo"
            ? "Open"
            : status.started
              ? "Continue"
              : "Start",
      };
    }
    case "marked": {
      const [first] = content.work;
      const one = count === 1 && first;
      const what = strong(one ? first.title : `${count} assignments`);
      return {
        text: person
          ? [strong(person.name), plain("marked"), what]
          : [what, plain(one ? "was marked" : "were marked")],
        facts: [
          one
            ? markWords(first.score, first.maxScore)
            : names(
                content.work.map((item) => item.title),
                count,
              ),
          ...inCourse,
        ],
        quote: one ? first.feedback : null,
        href: one ? `/assignments/detail?id=${first.id}` : "/assignments",
        action: "Open",
      };
    }
    case "text": {
      const [title, ...rest] = content.text.split(": ");
      const href = safeHref(content.url);
      return {
        text: [strong(title || "Notification")],
        facts: rest.length > 0 ? [rest.join(": ")] : [],
        quote: null,
        href,
        action: href ? "Open" : null,
      };
    }
  }
}

export type NoticeGroup = "Today" | "Yesterday" | "This week" | "Earlier";

const DAY = 24 * 60 * 60_000;

export function groupOf(at: Date, now = new Date()): NoticeGroup {
  const day = dayName(at, now);
  if (day === "today") return "Today";
  if (day === "yesterday") return "Yesterday";
  return now.getTime() - at.getTime() < 7 * DAY && !/\d/.test(day)
    ? "This week"
    : "Earlier";
}

/** The time of a recent one, the day of an older one. */
export function noticeTime(at: Date, now = new Date()) {
  const group = groupOf(at, now);
  return group === "Today" || group === "Yesterday"
    ? timeOfDay(at)
    : capital(dayName(at, now));
}

export function groupNotices(items: Notice[], now = new Date()) {
  const groups = new Map<NoticeGroup, Notice[]>();
  for (const item of items) {
    const group = groupOf(item.at, now);
    groups.set(group, [...(groups.get(group) ?? []), item]);
  }
  return [...groups];
}
