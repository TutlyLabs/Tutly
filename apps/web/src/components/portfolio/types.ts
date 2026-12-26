import type { RouterOutputs } from "@/trpc/react";

export type Page = Exclude<
  RouterOutputs["users"]["getPublicProfile"],
  { isPrivate: true }
>;
export type Work = Page["work"][number];
export type Project = RouterOutputs["portfolio"]["run"];
export type Proof = NonNullable<Page["proof"]>;

type Row = Record<string, unknown>;

/** Fields people have typed; old profiles hold anything. */
export const textOf = (row: unknown, key: string) => {
  const value = (row as Row | null)?.[key];
  return typeof value === "string" ? value.trim() : "";
};

export const rowsOf = (value: unknown): Row[] =>
  Array.isArray(value) ? (value as Row[]) : [];

/** A link people have typed, opened only when it leads to a website. */
export function webLink(typed: string): string | null {
  if (!typed) return null;
  try {
    const url = new URL(/^[a-z]+:/i.test(typed) ? typed : `https://${typed}`);
    return /^https?:$/.test(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

/** People type a whole address or only their name on the site. */
export const githubLink = (typed: string) =>
  !typed
    ? null
    : typed.includes("github.com")
      ? webLink(typed)
      : `https://github.com/${encodeURIComponent(typed.replace(/^@/, ""))}`;

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

const month = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  timeZone: "Asia/Kolkata",
});
const monthYear = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

/** "June 2026" */
export const inMonth = (date: Date) => monthYear.format(date);

/** "December" this year, otherwise "December 2025" */
export const lastMonth = (date: Date, now = new Date()) =>
  date.getFullYear() === now.getFullYear() ? month.format(date) : inMonth(date);

/** "May to July 2026", "January 2025 to March 2026", "Since May 2026" */
export function period(from: string, to: string): string {
  const [start, end] = [from, to].map((value) => new Date(value));
  const isDate = (date?: Date): date is Date => !!date && !isNaN(+date);
  if (!isDate(start)) return isDate(end) ? inMonth(end) : "";
  if (!isDate(end)) return `Since ${inMonth(start)}`;
  const [a, b] = [inMonth(start), inMonth(end)];
  if (a === b) return a;
  return start.getFullYear() === end.getFullYear()
    ? `${month.format(start)} to ${b}`
    : `${a} to ${b}`;
}

export const counted = (count: number, one: string, many = `${one}s`) =>
  `${count.toLocaleString("en-IN")} ${count === 1 ? one : many}`;

/** For entries of a list that wait behind "All 8", see `Expandable`. */
export const WAITS = "group-data-[all=false]/list:hidden";
export const WAITS_ON_PHONE = "max-md:group-data-[all=false]/list:hidden";
