import { expect, it } from "vitest";

import { changeFor } from "./other-batch";

const work = {
  title: "Assignment 6",
  link: null,
  dueDate: new Date("2026-12-30T18:29:59Z"),
  attempts: 1,
  mode: "SANDBOX" as const,
  details: null,
  detailsJson: { type: "doc" },
};
const form = {
  title: "Assignment 6",
  link: "",
  due: "2026-12-30",
  attempts: 1,
  mode: "SANDBOX" as const,
  text: undefined,
};
const other = {
  ...work,
  dueDate: new Date("2027-01-15T18:29:59Z"),
  attempts: 3,
  detailsJson: { type: "doc", content: [] },
};

it("changes only what was changed", () => {
  expect(changeFor(other, work, { ...form, title: "Modules" })).toEqual({
    title: "Modules",
    link: undefined,
    dueDate: new Date("2027-01-15"),
    maxSubmissions: 3,
    submissionMode: "SANDBOX",
    details: undefined,
    detailsJson: { type: "doc", content: [] },
  });
});

it("takes away what was taken away, and replaces the text", () => {
  expect(
    changeFor(other, work, { ...form, due: "", text: { type: "new" } }),
  ).toMatchObject({ dueDate: undefined, detailsJson: { type: "new" } });
});
