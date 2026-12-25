import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ClassesStep } from "./ClassesStep";
import { NamesStep } from "./NamesStep";
import type { StaffClass } from "./types";
import { matchClass, placeFile, type Choice, type ReportFile } from "./upload";

const day = (text: string) => new Date(`${text}T18:00:00+05:30`);
const cls = (
  id: string,
  courseId: string,
  number: number,
  date: string,
  recorded = 0,
): StaffClass => ({
  id,
  courseId,
  title: `session-${number}`,
  number,
  heldAt: day(date),
  hasTime: false,
  recorded,
});
const classes = [
  cls("m6", "mern", 6, "2026-08-03"),
  cls("d3", "dsa", 3, "2026-08-03"),
  cls("m7", "mern", 7, "2026-08-05"),
  cls("m8", "mern", 8, "2026-08-07", 40),
];
const courses = [
  { id: "mern", title: "Full Stack (MERN)", students: 3 },
  { id: "dsa", title: "DSA with Java", students: 3 },
];
const report = (id: string, date: string | null, names = ["Meera"]) => ({
  id,
  name: `${id}.csv`,
  report: {
    start: date ? day(date) : null,
    lines: names.map((name) => ({ name, minutes: 50 })),
  },
});

const words = (html: string) =>
  html
    .replace(/<svg.*?<\/svg>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

describe("ClassesStep", () => {
  const show = (
    files: ReportFile[],
    choices: Record<string, Choice | undefined> = {},
  ) =>
    words(
      renderToStaticMarkup(
        <ClassesStep
          files={files.map((file) => ({
            file,
            place: placeFile(file, classes, choices[file.id]),
            asked: placeFile(file, classes, undefined).is !== "PLACED",
          }))}
          classes={classes}
          courses={courses}
          onChoose={() => undefined}
          onNext={() => undefined}
        />,
      ),
    );

  it("asks only about the reports that fit no single class", () => {
    const text = show([
      report("two", "2026-08-03"),
      report("fits", "2026-08-05"),
      report("holiday", "2026-08-15"),
      { id: "marks", name: "marks.xlsx", report: null },
    ]);
    expect(text).toContain("1 of 4 reports has found its class");
    expect(text).toContain("Three need you.");
    expect(text).toMatch(/Two classes on that day.*Class 6.*Class 3/);
    expect(text).toContain("No class on that day Choose a class Leave out");
    expect(text).toContain("Not a report of a meeting Leave out");
    expect(text).toMatch(/These fit 1 fits\.csv.*Class 7/);
  });

  it("asks before it changes a class that has attendance", () => {
    const text = show([report("again", "2026-08-07")]);
    expect(text).toContain(
      "Class 8 has attendance already Replace it Add to it Leave out",
    );
  });

  it("keeps an answered question in its place, with a way back", () => {
    const text = show([report("two", "2026-08-03")], {
      two: { classId: "d3" },
    });
    expect(text).toContain("The report has found its class");
    expect(text).toMatch(/Class 3 DSA with Java Undo/);
    expect(text).not.toContain("These fit");
  });
});

describe("NamesStep", () => {
  const people = [
    { username: "24DIT05007", name: "Ananya Rao", email: null },
    { username: "24DIT05021", name: "Kabir Khan", email: null },
    { username: "24DIT05030", name: "Priyanka M", email: null },
  ].map((person) => ({ ...person, isStaff: false }));
  const contexts = new Map([["mern", { people, settled: [] }]]);
  const show = (
    names: string[],
    answers: [string, string | null][] = [],
    count = 1,
  ) =>
    words(
      renderToStaticMarkup(
        <NamesStep
          reports={classes.slice(0, count + 1).flatMap((item) =>
            item.courseId === "mern"
              ? [
                  matchClass(
                    {
                      classId: item.id,
                      courseId: "mern",
                      lines: report("a", "2026-08-03", names).report.lines,
                    },
                    contexts.get("mern")!,
                  ),
                ]
              : [],
          )}
          contexts={contexts}
          classes={classes}
          courses={courses}
          answers={new Map(answers)}
          onAnswer={() => undefined}
          presentFrom={40}
          onPresentFrom={() => undefined}
          single={count === 1}
          save={{ saved: 0, isSaving: false, failed: new Map() }}
          onSave={() => undefined}
        />,
      ),
    );

  it("suggests, and never decides by itself", () => {
    const text = show(["24DIT05007", "kabir", "iPhone"]);
    expect(text).toContain("1 person is placed, 2 names are open.");
    expect(text).toMatch(
      /kabir 50 minutes Kabir Khan 24DIT05021 Name fits Yes/,
    );
    expect(text).toMatch(/iPhone 50 minutes Search a student Leave out/);
    expect(text).toContain("Present 1 Left early 0 Not there 2");
    expect(text).toContain("Save attendance");
  });

  it("counts a name once it is settled", () => {
    const text = show(
      ["24DIT05007", "kabir", "iPhone"],
      [
        ["kabir", "24DIT05021"],
        ["m6 iphone", null],
      ],
    );
    expect(text).toContain("2 people are placed, every name is settled.");
    expect(text).toContain("Present 2 Left early 0 Not there 1");
    expect(text).toContain("Left out Undo");
  });

  it("asks once for many reports", () => {
    const text = show(["24DIT05007", "kabir"], [], 2);
    expect(text).toContain("Settled once, it counts in all 2 reports.");
    expect(text).toContain("kabir in 2 reports");
    expect(text).toContain("Present, on average 1 of 3");
    expect(text).toContain("Save 2 classes");
  });
});
