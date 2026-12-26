import { capital, dayName, onDay, timeOfDay } from "@/lib/when";

const isToday = (date: Date, now: Date) => dayName(date, now) === "today";

/** "11:15 am", and with the day when it is not today. */
export const moment = (date: Date, now: Date) =>
  isToday(date, now)
    ? timeOfDay(date)
    : `${capital(dayName(date, now))}, ${timeOfDay(date)}`;

/** "at 11:15 am", "on Monday at 11:15 am". */
export const atMoment = (date: Date, now: Date) =>
  isToday(date, now)
    ? `at ${timeOfDay(date)}`
    : `${onDay(date, now)} at ${timeOfDay(date)}`;

/** "today from 10:00 am to 11:15 am", with a second day when it needs one. */
export const fromTo = (from: Date, to: Date, now: Date) =>
  `${onDay(from, now)} from ${timeOfDay(from)} to ${
    dayName(from, now) === dayName(to, now)
      ? timeOfDay(to)
      : `${dayName(to, now)}, ${timeOfDay(to)}`
  }`;

export const minutesWords = (minutes: number) =>
  `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;

interface Front {
  opensAt: Date;
  closesAt: Date;
  fullTimeUntil: Date;
  latestEnd: Date;
  minutes: number | null;
  now: Date;
}

/** The first rule: how long, and until when. */
export function timeRule(front: Front): { title: string; text: string } {
  const { opensAt, closesAt, fullTimeUntil, latestEnd, minutes, now } = front;
  const end = atMoment(latestEnd, now);
  if (minutes === null)
    return {
      title: `Until ${moment(latestEnd, now)}`,
      text: "Whoever starts later has less time. Then it is handed in by itself.",
    };
  const title = `${minutesWords(minutes)}, from the moment you start`;
  const isExtra = latestEnd > closesAt;
  const from = moment(fullTimeUntil, now);
  if (fullTimeUntil <= opensAt || fullTimeUntil <= now)
    return {
      title,
      text: isExtra
        ? `For you it ends ${end} at the latest.`
        : `It closes ${end}, so start at once.`,
    };
  return {
    title,
    text: isExtra
      ? `Start before ${from} to have all of it. For you it ends ${end} at the latest.`
      : `It closes ${end}. Whoever starts after ${from} has less time.`,
  };
}
