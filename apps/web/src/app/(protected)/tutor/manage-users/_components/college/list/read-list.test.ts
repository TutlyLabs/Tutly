import { expect, it } from "vitest";

import { cellsOfText, readList, rowsOf } from "./read-list";

const read = (text: string) => readList(cellsOfText(text));

it("knows the columns of a sheet by their names", () => {
  const list = read(
    [
      "Lakeside College",
      "S.No\tReg. No.\tStudent Name\tFather's Name\tE-mail ID\tBlood group",
      "1\t26BSN001\tAnanya Rao\tRavi Rao\tananya@college.edu\tO+",
      "2\t26BSN002\tKabir Khan\tSameer Khan\t\tB+",
    ].join("\n"),
  )!;
  expect(list.uses).toEqual([
    "none",
    "username",
    "name",
    "none",
    "email",
    "none",
  ]);
  expect(rowsOf(list)).toEqual([
    {
      row: 2,
      username: "26BSN001",
      name: "Ananya Rao",
      email: "ananya@college.edu",
    },
    { row: 3, username: "26BSN002", name: "Kabir Khan", email: "" },
  ]);
});

it("knows them by what is in them, in any order", () => {
  const list = read(
    "divya.s@college.edu, Divya S, 24DIT05540\nx@y.edu, Priyanka R, 24DIT05541",
  )!;
  expect(list.head).toBeNull();
  expect(list.uses).toEqual(["email", "name", "username"]);
  expect(rowsOf(list)[0]).toMatchObject({ row: 1, username: "24DIT05540" });
});

it("puts a first and a last name together", () => {
  const list = read(
    "First name;Last name;Roll no\nAnanya;Rao;1001\nKabir;Khan;1002",
  )!;
  expect(rowsOf(list).map(({ name }) => name)).toEqual([
    "Ananya Rao",
    "Kabir Khan",
  ]);
});

it("keeps a comma inside quotes, and long numbers as they are", () => {
  expect(cellsOfText('1001,"Rao, Ananya"\n1002,"Khan, Kabir"')).toEqual([
    ["1001", "Rao, Ananya"],
    ["1002", "Khan, Kabir"],
  ]);
  const list = readList([
    ["Roll number", "Name"],
    [220012345678, "Ananya Rao"],
    ["007", "James B"],
  ])!;
  expect(rowsOf(list).map(({ username }) => username)).toEqual([
    "220012345678",
    "007",
  ]);
});

it("takes a list that is only names or only numbers", () => {
  expect(read("24DIT05540\n24DIT05541")!.uses).toEqual(["username"]);
  expect(read("Ananya Rao\nKabir Khan")!.uses).toEqual(["name"]);
  expect(read("")).toBeNull();
  expect(read("Name\tRoll no")).toBeNull();
});
