import { saveSheet } from "@/lib/sheet-file";

import type { FirstPassword } from "./use-make-passwords";

const HEAD = ["Name", "Roll number", "First password"];

const rowOf = ({ name, username, oneTimePassword }: FirstPassword) => [
  name,
  username,
  oneTimePassword,
];

/** For a sheet or a message: one line for each person, with tabs. */
export const asText = (people: readonly FirstPassword[]) =>
  [HEAD, ...people.map(rowOf)].map((row) => row.join("\t")).join("\n");

export const savePasswords = (people: readonly FirstPassword[]) =>
  saveSheet(
    "first-passwords",
    "First passwords",
    [HEAD, ...people.map(rowOf)],
    [32, 18, 18],
  );
