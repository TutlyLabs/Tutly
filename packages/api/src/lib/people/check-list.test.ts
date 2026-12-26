import { expect, it } from "vitest";

import type { KnownPerson } from "./check-list";
import { checkRows } from "./check-list";

const row = (username: string, name = "Ananya Rao", email = "") => ({
  row: 1,
  username,
  name,
  email,
});
const tara: KnownPerson = {
  id: "t",
  username: "26BSN018",
  name: "Tara Singh",
  image: null,
  email: "tara@college.edu",
  isHere: true,
};
const words = (rows: ReturnType<typeof row>[], known = [tara]) =>
  checkRows(
    rows.map((one, index) => ({ ...one, row: index + 2 })),
    known,
  ).map((one) => (one.kind === "problem" ? one.text : one.kind));

it("takes new people, with or without an email address", () => {
  expect(words([row("26BSN001"), row("26bsn002", "Kabir", "k@x.edu")])).toEqual(
    ["new", "new"],
  );
});

it("recognises somebody who is there already", () => {
  expect(
    words([
      row("26bsn018", "Singh, Tara"),
      row("26BSN018 ", "T.", "Tara@college.edu"),
    ]),
  ).toEqual(["known", "The same roll number is in row 2"]);
  expect(words([row("26BSN018", "")])).toEqual(["known"]);
});

it("never takes the number or the address of somebody else", () => {
  expect(words([row("26BSN018", "Tanvi Deshpande")])).toEqual([
    "26BSN018 belongs to Tara Singh",
  ]);
  expect(words([row("26BSN099", "Tanvi", "tara@college.edu")])).toEqual([
    "tara@college.edu belongs to Tara Singh, 26BSN018",
  ]);
});

it("says nothing about people of another college", () => {
  const elsewhere = [{ ...tara, isHere: false }];
  expect(
    words([row("26BSN018"), row("NEW-1", "A", "tara@college.edu")], elsewhere),
  ).toEqual([
    "This roll number is taken",
    "tara@college.edu is in use already",
  ]);
});

it("names what is missing or wrong in a row", () => {
  expect(
    words([
      row("", "Ananya Rao"),
      row("26BSN040", ""),
      row("26BSN051", "Joseph", "joseph@college"),
      row("a b c", "Meera"),
      row("26BSN060", "Meera", "m@x.edu"),
      row("26BSN061", "Mira", "M@x.edu"),
      row("", ""),
    ]),
  ).toEqual([
    "No roll number",
    "Only a roll number, 26BSN040",
    "joseph@college is not an email address",
    "A roll number has 3 to 30 letters, digits or dashes",
    "new",
    "The same email address is in row 6",
    "This row is empty",
  ]);
});
