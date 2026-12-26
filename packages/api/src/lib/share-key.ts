import { randomInt } from "node:crypto";

import { initialsOf } from "./certificates";
import { isUniqueViolation } from "./idempotency";
import { isUnder18 } from "./profile/audience";

/** Without letters and digits that look alike. */
const LETTERS = "23456789abcdefghjkmnpqrstuvwxyz";
const KEY_LENGTH = 7;
const ATTEMPTS = 4;

/** "dsa-sheet-7kq2m9x": readable in a chat, and not to be guessed. */
function newKey(title: string): string {
  const words = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
  const secret = Array.from(
    { length: KEY_LENGTH },
    () => LETTERS[randomInt(LETTERS.length)],
  ).join("");
  return words ? `${words}-${secret}` : secret;
}

/** Makes the key of a link and stores it. */
export async function keepNewKey(
  title: string,
  store: (key: string) => Promise<unknown>,
): Promise<string> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const key = newKey(title);
      await store(key);
      return key;
    } catch (error) {
      if (!isUniqueViolation(error) || attempt === ATTEMPTS) throw error;
    }
  }
}

/** What is read of the person who shares something. */
export const SENDER = {
  name: true,
  disabledAt: true,
  profile: { select: { dateOfBirth: true } },
} as const;

export const firstNameOf = (name: string) => name.trim().split(/\s+/)[0] ?? "";

/** Anybody can open a link: a first name, or initials below 18. */
export const senderOf = (
  {
    name,
    profile,
  }: { name: string; profile: { dateOfBirth: Date | null } | null },
  now = new Date(),
) =>
  isUnder18(profile?.dateOfBirth ?? null, now)
    ? initialsOf(name)
    : firstNameOf(name);
