import { z } from "zod";

import { normalizeUsername } from "@tutly/auth/usernames";

import type { CheckedList, ListedPerson } from "../../schemas/people";

type Checked = CheckedList[number];

export interface KnownPerson {
  id: string;
  username: string;
  name: string;
  image: string | null;
  email: string | null;
  /** In the college of whoever adds the list. */
  isHere: boolean;
}

/** What a new roll number may look like. Older ones stay as they are. */
export const isUsername = (username: string) => USERNAME.test(username);
export const USERNAME_RULE =
  "A roll number has 3 to 30 letters, digits or dashes";
const USERNAME = /^[\p{L}\p{N}](?:[\p{L}\p{N}._-]{1,28})[\p{L}\p{N}]$/u;
const problem = (text: string): Checked => ({ kind: "problem", text });

const wordsOf = (name: string) =>
  name
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter((word) => word.length > 2);

/** "Ananya R" is "Rao, Ananya", but Tanvi is not Tara. */
function isSameName(a: string, b: string) {
  const other = new Set(wordsOf(b));
  return (
    a.trim().toLowerCase() === b.trim().toLowerCase() ||
    wordsOf(a).some((word) => other.has(word))
  );
}

const emailOf = (row: ListedPerson) => row.email.toLowerCase();

/**
 * What would happen to each row of a list. Nobody who exists is ever changed:
 * a row either is somebody new, or somebody known, or it needs a look.
 */
export function checkRows(
  rows: readonly ListedPerson[],
  known: readonly KnownPerson[],
): Checked[] {
  const byUsername = new Map(
    known.map((person) => [normalizeUsername(person.username), person]),
  );
  const byEmail = new Map(
    known.flatMap((person) =>
      person.email ? [[person.email.toLowerCase(), person] as const] : [],
    ),
  );
  const firstRow = new Map<string, number>();
  const seenBefore = (key: string, row: number) => {
    const first = firstRow.get(key);
    if (first === undefined) firstRow.set(key, row);
    return first;
  };

  return rows.map((row): Checked => {
    const username = normalizeUsername(row.username);
    const email = emailOf(row);
    if (!username && !row.name && !email) return problem("This row is empty");
    if (!username) return problem("No roll number");
    const twice = seenBefore(`number ${username}`, row.row);
    if (twice !== undefined)
      return problem(`The same roll number is in row ${twice}`);

    const holder = byUsername.get(username);
    if (holder) {
      const isSame =
        !row.name ||
        isSameName(row.name, holder.name) ||
        (email !== "" && email === holder.email?.toLowerCase());
      if (!holder.isHere) return problem("This roll number is taken");
      if (!isSame) return problem(`${username} belongs to ${holder.name}`);
      const { id, name, image } = holder;
      return {
        kind: "known",
        person: { id, name, image, username: holder.username },
      };
    }
    if (!isUsername(username)) return problem(USERNAME_RULE);
    if (!row.name) return problem(`Only a roll number, ${username}`);
    if (!email) return { kind: "new" };
    if (!z.email().safeParse(email).success)
      return problem(`${row.email} is not an email address`);
    const sameEmail = seenBefore(`email ${email}`, row.row);
    if (sameEmail !== undefined)
      return problem(`The same email address is in row ${sameEmail}`);
    const owner = byEmail.get(email);
    if (!owner) return { kind: "new" };
    return problem(
      owner.isHere
        ? `${row.email} belongs to ${owner.name}, ${owner.username}`
        : `${row.email} is in use already`,
    );
  });
}
