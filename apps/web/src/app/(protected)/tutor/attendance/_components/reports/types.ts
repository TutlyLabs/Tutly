import type { HeldClass } from "./upload";

export interface StaffClass extends HeldClass {
  title: string;
  /** From the title, or counted by date. */
  number: number | null;
}

export interface StaffCourse {
  id: string;
  title: string;
  students: number;
}

export const PRESENT_FROM = { usual: 40, min: 5, max: 600, step: 5 };

const WORDS = "None One Two Three Four Five Six Seven Eight Nine Ten".split(
  " ",
);

/** "Three" at the start of a sentence, "24" above ten. */
export const inWords = (count: number) => WORDS[count] ?? String(count);

export const plural = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`;
