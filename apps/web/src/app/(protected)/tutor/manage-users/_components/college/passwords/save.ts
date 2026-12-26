import { loadWithRetry } from "@/lib/load-with-retry";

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

export async function saveSheet(people: readonly FirstPassword[]) {
  const { utils, writeFile } = await loadWithRetry(() => import("xlsx"));
  const sheet = utils.aoa_to_sheet([HEAD, ...people.map(rowOf)]);
  sheet["!cols"] = [{ wch: 32 }, { wch: 18 }, { wch: 18 }];
  const book = utils.book_new();
  utils.book_append_sheet(book, sheet, "First passwords");
  writeFile(book, "first-passwords.xlsx");
}
