import { describe, expect, it } from "vitest";

import type { ReadLine } from "./index";
import { readLine } from "./index";

/** Saturday 26 December 2026, 10:00 in India. */
const NOW = new Date("2026-12-26T04:30:00Z");
const TODAY = "2026-12-26";

const read = (text: string, now = NOW, ignored?: string[]) => {
  const { found, ...rest } = readLine(text, now, ignored);
  for (const { start, end, text: words } of found)
    expect(text.slice(start, end)).toBe(words);
  return Object.fromEntries(
    Object.entries(rest).filter(([, value]) => value !== null),
  ) as Partial<ReadLine>;
};

const each = (cases: [string, Partial<ReadLine>][], now = NOW) => {
  for (const [text, expected] of cases)
    expect(read(text, now), text).toEqual(expected);
};

describe("a line with a day", () => {
  it("reads the example of the page", () => {
    each([
      [
        "DBMS record friday 5pm",
        { title: "DBMS record", day: "2027-01-01", time: "17:00" },
      ],
    ]);
    expect(readLine("DBMS record friday 5pm", NOW).found).toEqual([
      { kind: "day", text: "friday", start: 12, end: 18 },
      { kind: "time", text: "5pm", start: 19, end: 22 },
    ]);
  });

  it("knows near days", () => {
    each([
      ["Call Amma today", { title: "Call Amma", day: TODAY }],
      [
        "tomorrow: buy graph sheets",
        { title: "buy graph sheets", day: "2026-12-27" },
      ],
      ["Essay by tmrw", { title: "Essay", day: TODAY, due: "2026-12-27" }],
      ["Essay day after tomorrow", { title: "Essay", day: "2026-12-28" }],
      ["Return book in 3 days", { title: "Return book", day: "2026-12-29" }],
      ["Dentist in two weeks", { title: "Dentist", day: "2027-01-09" }],
      ["Renew pass in a month", { title: "Renew pass", day: "2027-01-26" }],
      [
        "Read chapter 4 next week",
        { title: "Read chapter 4", day: "2026-12-28" },
      ],
      ["Pay fees next month", { title: "Pay fees", day: "2027-01-01" }],
      [
        "Pay fees by end of the month",
        { title: "Pay fees", day: TODAY, due: "2026-12-31" },
      ],
      ["Clean room this weekend", { title: "Clean room", day: TODAY }],
      ["Trek next weekend", { title: "Trek", day: "2027-01-02" }],
    ]);
  });

  it("knows weekdays", () => {
    each([
      ["Lab on Monday", { title: "Lab", day: "2026-12-28" }],
      ["thu submit form", { title: "submit form", day: "2026-12-31" }],
      [
        "Submit on friday the record",
        { title: "Submit the record", day: "2027-01-01" },
      ],
      ["Revision saturday", { title: "Revision", day: "2027-01-02" }],
      ["Revision this saturday", { title: "Revision", day: TODAY }],
      // Its time is still to come.
      [
        "Revision saturday 6pm",
        { title: "Revision", day: TODAY, time: "18:00" },
      ],
      [
        "Revision saturday 9am",
        { title: "Revision", day: "2027-01-02", time: "09:00" },
      ],
    ]);
    const monday = new Date("2026-12-28T04:30:00Z");
    each(
      [
        ["Viva friday", { title: "Viva", day: "2027-01-01" }],
        ["Viva next friday", { title: "Viva", day: "2027-01-08" }],
      ],
      monday,
    );
  });

  it("knows dates, the day before the month", () => {
    each([
      ["Exam 14 feb", { title: "Exam", day: "2027-02-14" }],
      ["Exam on February 14th", { title: "Exam", day: "2027-02-14" }],
      ["Exam 14th of Feb 2028", { title: "Exam", day: "2028-02-14" }],
      ["Exam 14/2", { title: "Exam", day: "2027-02-14" }],
      ["Exam 05/03/27 hall 2", { title: "Exam hall 2", day: "2027-03-05" }],
      ["Exam 14-02-2027", { title: "Exam", day: "2027-02-14" }],
      ["Exam 2027-02-14", { title: "Exam", day: "2027-02-14" }],
      ["Fees by the 5th", { title: "Fees", day: TODAY, due: "2027-01-05" }],
      ["Party 26 dec", { title: "Party", day: TODAY }],
      ["Party 25 dec", { title: "Party", day: "2027-12-25" }],
      ["Leap 29 feb", { title: "Leap", day: "2028-02-29" }],
    ]);
  });

  it("understands everyday words of Indian languages", () => {
    const tomorrow = { title: "Maths", day: "2026-12-27" };
    for (const word of [
      "kal",
      "Repu",
      "naalai",
      "naale",
      "udya",
      "कल",
      "రేపు",
      "நாளை",
      "ನಾಳೆ",
      "നാളെ",
      "কাল",
    ])
      each([[`Maths ${word}`, tomorrow]]);
    each([
      ["aaj Maths", { title: "Maths", day: TODAY }],
      ["Maths parso", { title: "Maths", day: "2026-12-28" }],
      ["Maths ellundi", { title: "Maths", day: "2026-12-28" }],
      [
        "Maths somvar 5 baje",
        { title: "Maths", day: "2026-12-28", time: "17:00" },
      ],
      ["Maths shukravaram", { title: "Maths", day: "2027-01-01" }],
      [
        "roz riyaz",
        { title: "riyaz", day: TODAY, repeat: { every: "day", step: 1 } },
      ],
    ]);
  });

  it("begins today when there is a deadline", () => {
    each([
      [
        "Record by monday 10am",
        { title: "Record", day: TODAY, due: "2026-12-28T10:00" },
      ],
      [
        "Record friday by 5pm",
        { title: "Record", day: TODAY, due: "2027-01-01T17:00" },
      ],
      ["Form due on 5 jan", { title: "Form", day: TODAY, due: "2027-01-05" }],
      [
        "Form before 6pm",
        { title: "Form", day: TODAY, due: "2026-12-26T18:00" },
      ],
      [
        "Report every friday by 5pm",
        {
          title: "Report",
          day: "2027-01-01",
          time: "17:00",
          repeat: { every: "week", step: 1, weekdays: [5] },
        },
      ],
      ["Money due to Ravi", { title: "Money due to Ravi" }],
    ]);
  });

  it("takes the last of two days", () => {
    each([
      [
        "Monday report by friday",
        { title: "Monday report", day: TODAY, due: "2027-01-01" },
      ],
      ["Plan may fest 3 march", { title: "Plan may fest", day: "2027-03-03" }],
    ]);
  });
});

describe("a line with a time", () => {
  it("reads clocks", () => {
    each([
      [
        "Gym 6:30 am tomorrow",
        { title: "Gym", day: "2026-12-27", time: "06:30" },
      ],
      ["Gym at 5.30pm", { title: "Gym", day: TODAY, time: "17:30" }],
      ["Gym 17:45", { title: "Gym", day: TODAY, time: "17:45" }],
      ["Gym 5:30", { title: "Gym", day: TODAY, time: "17:30" }],
      ["Lunch noon", { title: "Lunch", day: TODAY, time: "12:00" }],
      [
        "Upload by midnight",
        { title: "Upload", day: TODAY, due: "2026-12-26T23:59" },
      ],
      ["Meet at 12 am", { title: "Meet", day: "2026-12-27", time: "00:00" }],
      ["Film tonight", { title: "Film", day: TODAY, time: "20:00" }],
    ]);
  });

  it("reads parts of a day only beside a day", () => {
    each([
      [
        "Revise tomorrow morning",
        { title: "Revise", day: "2026-12-27", time: "09:00" },
      ],
      [
        "Revise friday evening",
        { title: "Revise", day: "2027-01-01", time: "18:00" },
      ],
      ["Plan the evening show", { title: "Plan the evening show" }],
    ]);
  });

  it("guesses the half of the day", () => {
    each([
      ["Tuition at 4", { title: "Tuition", day: TODAY, time: "16:00" }],
      [
        "Tuition at 9 on monday",
        { title: "Tuition", day: "2026-12-28", time: "09:00" },
      ],
      [
        "Meet Ravi at 5 near library",
        { title: "Meet Ravi near library", day: TODAY, time: "17:00" },
      ],
      // 9 in the morning is over.
      ["Tuition at 9", { title: "Tuition", day: TODAY, time: "21:00" }],
    ]);
  });

  it("moves a time that is over to tomorrow", () => {
    each([
      ["Gym 6am", { title: "Gym", day: "2026-12-27", time: "06:00" }],
      ["Gym today 6am", { title: "Gym", day: TODAY, time: "06:00" }],
    ]);
  });

  it("reads a length", () => {
    each([
      [
        "Lab 2-4pm monday",
        { title: "Lab", day: "2026-12-28", time: "14:00", minutes: 120 },
      ],
      [
        "Lab 11 to 1pm",
        { title: "Lab", day: TODAY, time: "11:00", minutes: 120 },
      ],
      ["Practise guitar for 25 min", { title: "Practise guitar", minutes: 25 }],
      ["Practise guitar 1.5 hours", { title: "Practise guitar", minutes: 90 }],
      [
        "Read for an hour tomorrow",
        { title: "Read", day: "2026-12-27", minutes: 60 },
      ],
      ["Run 1h 30m", { title: "Run", minutes: 90 }],
    ]);
  });
});

describe("a line that repeats", () => {
  it("reads days, weeks and months", () => {
    const daily = { every: "day", step: 1 } as const;
    const weekly = (...weekdays: number[]) =>
      ({ every: "week", step: 1, weekdays }) as const;
    each([
      [
        "Two problems every day",
        { title: "Two problems", day: TODAY, repeat: daily },
      ],
      [
        "Water plants every 2 days",
        {
          title: "Water plants",
          day: TODAY,
          repeat: { every: "day", step: 2 },
        },
      ],
      [
        "Run every other day",
        { title: "Run", day: TODAY, repeat: { every: "day", step: 2 } },
      ],
      [
        "Lab every monday 2pm",
        { title: "Lab", day: "2026-12-28", time: "14:00", repeat: weekly(1) },
      ],
      [
        "Gym every mon, wed and fri",
        { title: "Gym", day: "2026-12-28", repeat: weekly(1, 3, 5) },
      ],
      [
        "Gym every tue thu",
        { title: "Gym", day: "2026-12-29", repeat: weekly(2, 4) },
      ],
      [
        "Tests on sundays",
        { title: "Tests", day: "2026-12-27", repeat: weekly(7) },
      ],
      [
        "Standup weekdays 9:30am",
        {
          title: "Standup",
          day: "2026-12-28",
          time: "09:30",
          repeat: weekly(1, 2, 3, 4, 5),
        },
      ],
      ["Laundry weekly", { title: "Laundry", day: TODAY, repeat: weekly(6) }],
      [
        "Review every 2 weeks from monday",
        {
          title: "Review",
          day: "2026-12-28",
          repeat: { every: "week", step: 2, weekdays: [1] },
        },
      ],
      [
        "Mess bill every month on the 5th",
        {
          title: "Mess bill",
          day: "2027-01-05",
          repeat: { every: "month", step: 1, monthDay: 5 },
        },
      ],
      [
        "Rent every 31st",
        {
          title: "Rent",
          day: "2026-12-31",
          repeat: { every: "month", step: 1, monthDay: 31 },
        },
      ],
      [
        "Mock test daily until 14 feb",
        {
          title: "Mock test",
          day: TODAY,
          repeat: { ...daily, until: "2027-02-14" },
        },
      ],
    ]);
  });

  it("starts tomorrow when today's time is over", () => {
    each([
      [
        "Yoga every day 6am",
        {
          title: "Yoga",
          day: "2026-12-27",
          time: "06:00",
          repeat: { every: "day", step: 1 },
        },
      ],
    ]);
  });
});

describe("a line without a date", () => {
  it("stays as it is", () => {
    for (const title of [
      "Read chapter 14",
      "Solve 2 problems",
      "Look at 3 problems",
      "Sun and planets notes",
      "Sat with Ravi, ask for notes",
      "Finish 1/2 of the sheet",
      "Problems 5-10",
      "Version 1.2 notes",
      "March past practice",
      "You may skip this",
      "Watch 30 min video on trees",
      "Learn about second normal form",
      "Kalman filter",
      "Data structures: monotone stack",
      "Read 99/99",
      "Room 25:99",
      "Todayish",
      "नमस्ते",
      "x",
    ])
      each([[title, { title }]]);
  });

  it("keeps a line that is nothing but a date", () => {
    each([["friday", { title: "friday", day: "2027-01-01" }]]);
    each([["", { title: "" }]]);
  });

  it("leaves words alone that were turned back", () => {
    each([
      [
        "Watch friday 5pm",
        { title: "Watch", day: "2027-01-01", time: "17:00" },
      ],
    ]);
    expect(read("Watch friday 5pm", NOW, ["Friday"])).toEqual({
      title: "Watch friday",
      day: TODAY,
      time: "17:00",
    });
    expect(read("Watch friday 5pm", NOW, ["friday", "5pm"])).toEqual({
      title: "Watch friday 5pm",
    });
  });

  it("follows the day in India, not the clock of the server", () => {
    const afterMidnight = new Date("2026-12-26T18:31:00Z");
    expect(read("Essay today", afterMidnight).day).toBe("2026-12-27");
  });

  it("never fails and only takes words away", () => {
    const words =
      "every mon friday next 5pm at 14 feb 31/2 2027-02-30 until for 90 min tonight on by the 1st - , 0 week weekend kal 99999".split(
        " ",
      );
    let seed = 7;
    const random = (max: number) =>
      (seed = (seed * 48_271) % 2_147_483_647) % max;
    for (let round = 0; round < 3000; round++) {
      const text = Array.from(
        { length: random(8) },
        () => words[random(words.length)],
      ).join(" ");
      const { title, day, time, found } = readLine(text, NOW);
      expect(title === "" || day === null || day >= TODAY, text).toBe(true);
      expect(time ?? "00:00", text).toMatch(/^([01]\d|2[0-3]):[0-5]\d$/);
      let end = 0;
      for (const hit of found) {
        expect(hit.start, text).toBeGreaterThanOrEqual(end);
        end = hit.end;
      }
    }
  });
});
