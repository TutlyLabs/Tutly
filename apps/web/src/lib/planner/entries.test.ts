import { describe, expect, it } from "vitest";

import { entriesOf, laterOf, listOf, todayOf } from "./entries";
import { entry, NOW, todo, tracker, work } from "./test-kit";
import { trackedOf } from "./trackers";

const DAY = 24 * 60 * 60_000;
const at = (time: string, day = "2026-12-26") =>
  new Date(`${day}T${time}:00+05:30`);
const titles = (entries: ReturnType<typeof laterOf>) =>
  entries.map((entry) => entry.work?.title ?? entry.todo?.title);

describe("today", () => {
  it("puts course work and own todos in one list", () => {
    const cls = work({ kind: "WATCH", title: "Class 52" });
    const record = todo({ title: "Record" });
    const step = todo({ parentId: record.id, title: "Experiment 6" });
    const { open } = todayOf(entriesOf([step, record], [cls]), NOW);
    expect(titles(open)).toEqual(["Class 52", "Record"]);
    expect(open[1]?.steps).toEqual([step]);
  });

  it("follows the order of the student, and the clock for the rest", () => {
    const entries = entriesOf(
      [
        todo({ title: "Second", order: 2 }),
        todo({ title: "Call home", time: "21:00" }),
        todo({ title: "First", order: 1 }),
        todo({ title: "Within the hour", time: "16:30" }),
        todo({ title: "Forgotten", time: "09:00" }),
      ],
      [],
    );
    expect(titles(todayOf(entries, NOW).open)).toEqual([
      "Forgotten",
      "Within the hour",
      "First",
      "Second",
      "Call home",
    ]);
  });

  it("takes along what is left, and offers old todos together", () => {
    const { open, old } = todayOf(
      entriesOf(
        [
          todo({ title: "Yesterday", day: "2026-12-25" }),
          todo({ title: "Last week", day: "2026-12-19" }),
          todo({ title: "Old", day: "2026-12-18" }),
          todo({
            title: "Old but daily",
            day: "2026-12-01",
            repeat: { every: "day", step: 1 },
          }),
          todo({ title: "Tomorrow", day: "2026-12-27" }),
          todo({ title: "Later", day: null }),
        ],
        [],
      ),
      NOW,
    );
    expect(titles(open)).toEqual(["Yesterday", "Last week", "Old but daily"]);
    expect(titles(old)).toEqual(["Old"]);
  });

  it("shows work a week before its date, unless it is planned", () => {
    const soon = work({ title: "Soon", due: "2027-01-02T10:00" });
    const planned = work({ title: "Planned", due: "2026-12-28" });
    const works = [
      soon,
      planned,
      work({ title: "Far", due: "2027-01-03" }),
      work({ title: "Late", due: "2026-12-20" }),
    ];
    const plan = todo({ id: planned.key, title: "", day: "2026-12-27" });
    const entries = entriesOf([plan], works);
    expect(titles(todayOf(entries, NOW).open)).toEqual(["Soon", "Late"]);
    expect(titles(listOf(entries, "2026-12-27", NOW))).toEqual(["Planned"]);
    expect(titles(listOf(entries, "2026-12-28", NOW))).toEqual([]);
    expect(titles(listOf(entries, "2027-01-02", NOW))).toEqual(["Soon"]);
  });

  it("has live classes until they are over", () => {
    const live = work({
      kind: "LIVE",
      title: "Live",
      heldAt: at("15:00"),
      endsAt: at("16:30"),
    });
    const entries = entriesOf([todo({ title: "Own" })], [live]);
    expect(titles(todayOf(entries, NOW).open)).toEqual(["Live", "Own"]);
    expect(titles(todayOf(entries, at("16:31")).open)).toEqual(["Own"]);
  });

  it("lists what was done today, the latest first", () => {
    const { open, done } = todayOf(
      entriesOf(
        [
          todo({ title: "Morning", doneAt: at("09:00") }),
          todo({ title: "Yesterday", doneAt: at("23:59", "2026-12-25") }),
          todo({ title: "Planned for later", day: null, doneAt: at("15:00") }),
        ],
        [work({ title: "Handed in", doneAt: at("12:00") })],
      ),
      NOW,
    );
    expect(open).toEqual([]);
    expect(titles(done)).toEqual(["Planned for later", "Handed in", "Morning"]);
  });

  it("changes at midnight in India", () => {
    const entries = entriesOf([todo({ day: "2026-12-27" })], []);
    expect(todayOf(entries, at("23:59")).open).toHaveLength(0);
    expect(todayOf(entries, at("00:00", "2026-12-27")).open).toHaveLength(1);
  });
});

describe("the week", () => {
  it("shows the days on which a repeat will come", () => {
    const entries = entriesOf(
      [
        todo({ title: "Daily", repeat: { every: "day", step: 1 } }),
        todo({
          title: "Lab",
          day: "2026-12-28",
          repeat: { every: "week", step: 1, weekdays: [1, 3] },
        }),
      ],
      [],
    );
    const on = (day: string) => titles(listOf(entries, day, NOW));
    expect(on("2026-12-26")).toEqual(["Daily"]);
    expect(on("2026-12-27")).toEqual(["Daily"]);
    expect(on("2026-12-28").sort()).toEqual(["Daily", "Lab"]);
    expect(on("2026-12-29")).toEqual(["Daily"]);
    expect(on("2026-12-30").sort()).toEqual(["Daily", "Lab"]);
    expect(
      listOf(entries, "2026-12-30", NOW).every(({ isAhead }) => isAhead),
    ).toBe(true);
  });

  it("keeps what was done on its day", () => {
    const yesterday = new Date(NOW.getTime() - DAY);
    const entries = entriesOf(
      [
        todo({ title: "Done", day: "2026-12-20", doneAt: yesterday }),
        todo({ title: "Left", day: "2026-12-25" }),
      ],
      [],
    );
    expect(titles(listOf(entries, "2026-12-25", NOW))).toEqual(["Done"]);
    expect(titles(listOf(entries, "2026-12-26", NOW))).toEqual(["Left"]);
  });
});

it("keeps todos without a day, and course work the student put there", () => {
  const cls = work({ kind: "WATCH", title: "Class 40" });
  const entries = entriesOf(
    [
      todo({ title: "Second", day: null, order: 2 }),
      todo({ title: "First", day: null, order: 1, time: "09:00" }),
      todo({ title: "Done", day: null, doneAt: NOW }),
      todo({ id: cls.key, title: "", day: null, order: 3 }),
      // Its class is gone.
      todo({ id: "class:gone", title: "", day: null }),
    ],
    [cls],
  );
  expect(titles(laterOf(entries))).toEqual(["First", "Second", "Class 40"]);
});

describe("trackers in the list", () => {
  const TODAY = "2026-12-26";
  const guitar = tracker({ title: "Guitar", kind: "AMOUNT", perDay: 20 });
  const sheet = tracker({ title: "A list without a number a day" });
  const minutes = (day: string, amount: number) =>
    entry({ trackerId: guitar.id, day, amount });
  const entriesWith = (...entries: ReturnType<typeof entry>[]) =>
    entriesOf(
      [todo({ title: "Own" }), todo({ title: "Evening", time: "21:00" })],
      [],
      trackedOf([guitar, sheet], entries),
      TODAY,
    );
  const names = (entries: ReturnType<typeof laterOf>) =>
    entries.map(
      ({ todo: own, tracked }) => own?.title ?? tracked?.tracker.title,
    );

  it("stand after the todos until the day has its number", () => {
    const some = todayOf(entriesWith(minutes(TODAY, 15)), NOW);
    expect(names(some.open)).toEqual(["Own", "Guitar", "Evening"]);
    const all = todayOf(
      entriesWith(minutes(TODAY, 15), minutes(TODAY, 5)),
      NOW,
    );
    expect(names(all.open)).toEqual(["Own", "Evening"]);
    expect(names(all.done)).toEqual(["Guitar"]);
  });

  it("are done on their days of the week, and come on the next ones", () => {
    const entries = entriesWith(
      minutes("2026-12-24", 20),
      minutes("2026-12-25", 5),
    );
    expect(names(listOf(entries, "2026-12-24", NOW))).toEqual(["Guitar"]);
    expect(names(listOf(entries, "2026-12-25", NOW))).toEqual([]);
    expect(names(listOf(entries, "2026-12-27", NOW))).toEqual(["Guitar"]);
  });

  it("stay away once they are put aside", () => {
    const ended = { ...guitar, finishedAt: NOW };
    const entries = entriesOf([], [], trackedOf([ended], []), TODAY);
    expect(entries).toEqual([]);
  });
});
