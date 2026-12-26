import type { Outline } from "@/components/learn/ClassRow";
import { classHref, markWords } from "@/components/learn/ClassRow";
import { capital, dayName, dueWords, timeOfDay } from "@/lib/when";
import type { RouterOutputs } from "@/trpc/react";
import { classTitle, numberInTitle } from "@tutly/utils/titles";

export type Notice = RouterOutputs["notifications"]["feed"]["items"][number];

export interface NoticeWords {
  /** What happened. */
  title: string;
  /** What it is about. It stands behind the time. */
  about: string | null;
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

/** "Assignment 11: a form that validates" is a number and a name. */
function splitTitle(title: string): [string, string | null] {
  const parts = /^([\p{L}]+ ?\d+(?:\.\d+)?): (.+)$/u.exec(title.trim());
  return parts?.[1] && parts[2] ? [parts[1], parts[2]] : [title.trim(), null];
}

/** One sentence, so only its first word has a capital. */
const join = (...parts: (string | null | false | undefined)[]) =>
  parts
    .filter((part): part is string => typeof part === "string" && part !== "")
    .map((part, index) =>
      index === 0 ? part : `${part.charAt(0).toLowerCase()}${part.slice(1)}`,
    )
    .join(", ") || null;

const courseHref = (course: Outline["course"] | Notice["course"]) =>
  course ? `/courses/detail?id=${course.id}` : "/courses";

/** Only places inside Tutly, or a proper address. */
export function safeHref(url: string | null) {
  if (!url) return null;
  if (/^\/(?![/\\])/.test(url)) return url;
  return /^https:\/\//i.test(url) ? url : null;
}

export function noticeWords({
  content,
  count,
  person,
  course,
}: Notice): NoticeWords {
  switch (content.kind) {
    case "message":
    case "mention": {
      const { groupId, group, quote, canReply } = content;
      const from = person?.name ?? "Somebody";
      const once = count === 1;
      return {
        title:
          content.kind === "message"
            ? once
              ? `${from} wrote to you`
              : `${from}, ${count} messages`
            : once
              ? `${from} mentioned you in ${group}`
              : `You were mentioned ${count} times in ${group}`,
        about: quote,
        href: `/community?g=${groupId}`,
        action: canReply ? "Reply" : "Open",
      };
    }
    case "class":
    case "missed":
    case "recording": {
      const { kind, classes } = content;
      const [first] = classes;
      const one = count === 1 ? first : undefined;
      const things = {
        class: "new classes",
        missed: "classes",
        recording: "recordings",
      }[kind];
      const what = one ? classTitle(one.title) : `${count} ${things}`;
      const canWatch = classes.some((cls) => cls.hasRecording);
      const number =
        one?.number && numberInTitle(one.title) === null
          ? `Class ${one.number}`
          : null;
      const from = person?.name ?? "Your mentor";
      return {
        title: {
          class: one ? `New: ${what}` : what,
          missed: `You missed ${what}`,
          recording: one
            ? `${from} sent you the recording of ${what}`
            : `${from} sent you ${what}`,
        }[kind],
        about: join(
          one
            ? number
            : classNames(
                classes.map(({ title }) => title),
                count,
              ),
          one && kind === "missed" && canWatch && "The recording is up",
        ),
        href: one && course ? classHref(course.id, one.id) : courseHref(course),
        action: one && canWatch ? "Watch" : "Open",
      };
    }
    case "assignment": {
      const [first] = content.work;
      if (count > 1 || !first) {
        return {
          title: `${count} new assignments`,
          about: join(
            names(
              content.work.map((item) => splitTitle(item.title)[0]),
              count,
            ),
          ),
          href: "/assignments",
          action: "Open",
        };
      }
      const { dueDate, status } = first;
      const [title, about] = splitTitle(first.title);
      return {
        title: `New: ${title}`,
        about: join(
          about,
          status.kind === "todo" && dueDate && whenDue(dueDate),
          status.kind === "waiting" && "Handed in",
          status.kind === "marked" && markWords(status.score, status.maxScore),
        ),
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
      const one = count === 1 ? first : undefined;
      const what = one ? splitTitle(one.title)[0] : `${count} assignments`;
      return {
        title: person
          ? `${person.name} marked ${what}`
          : `${what} ${one ? "was" : "were"} marked`,
        about: join(
          one
            ? markWords(one.score, one.maxScore)
            : names(
                content.work.map((item) => splitTitle(item.title)[0]),
                count,
              ),
          one?.feedback && `“${one.feedback}”`,
        ),
        href: one ? `/assignments/detail?id=${one.id}` : "/assignments",
        action: "Open",
      };
    }
    case "notice":
      return {
        title: content.title,
        about: content.text.replace(/\s+/g, " "),
        href: "/community?g=notices",
        action: "Open",
      };
    case "text": {
      const [title, ...rest] = content.text.split(": ");
      const href = safeHref(content.url);
      return {
        title: title || "Notification",
        about: rest.join(": ") || null,
        href,
        action: href ? "Open" : null,
      };
    }
  }
}

export type NoticeGroup = "Today" | "Yesterday" | "Earlier";

export function groupOf(at: Date, now = new Date()): NoticeGroup {
  const day = dayName(at, now);
  if (day === "today") return "Today";
  return day === "yesterday" ? "Yesterday" : "Earlier";
}

/** The time of a recent one, the day of an older one. */
export function noticeTime(at: Date, now = new Date()) {
  const group = groupOf(at, now);
  return group === "Earlier" ? capital(dayName(at, now)) : timeOfDay(at);
}

export function groupNotices(items: Notice[], now = new Date()) {
  const groups = new Map<NoticeGroup, Notice[]>();
  for (const item of items) {
    const group = groupOf(item.at, now);
    groups.set(group, [...(groups.get(group) ?? []), item]);
  }
  return [...groups];
}
