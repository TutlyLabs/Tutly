import { describe, expect, it } from "vitest";

import { bannerProps } from "./banner-props";

const now = new Date("2026-12-17T14:00:00Z");
const course = { id: "c1", title: "Full Stack Web Development" };
const teacher = { id: "u1", username: "LI", name: "Lakshmi Iyer", image: null };
const usual = {
  kind: "class" as const,
  course,
  teacher,
  class: {
    id: "k21",
    title: "Mutations and rollbacks",
    courseId: "c1",
    number: 21,
    date: new Date("2026-12-10T04:30:00Z"),
    recorded: true,
    live: false,
    hasVideo: true,
  },
  progress: { done: 13, total: 15 },
  work: {
    id: "a14",
    title: "Optimistic cart",
    dueDate: null,
    started: false,
    classNumber: 21,
    course,
  },
  nextClassAt: null,
};

describe("bannerProps", () => {
  it("shows the newest class and its work without a date", () => {
    expect(bannerProps(usual, "College", now)).toMatchObject({
      eyebrow: "Class 21",
      title: "Mutations and rollbacks",
      when: "Recorded 10 December",
      action: {
        label: "Watch class",
        href: "/courses/class?id=c1&classId=k21",
        play: true,
      },
      next: { title: "Optimistic cart", detail: "Not handed in yet" },
    });
  });

  it("does not repeat a number the title already has", () => {
    const { eyebrow } = bannerProps(
      { ...usual, class: { ...usual.class, title: "Day 18: effects" } },
      undefined,
      now,
    );
    expect(eyebrow).toBeUndefined();
  });

  it("says when there is nothing to hand in or to watch", () => {
    const props = bannerProps(
      { ...usual, work: null, class: { ...usual.class, hasVideo: false } },
      undefined,
      now,
    );
    expect(props.next).toEqual({ title: "Nothing to hand in for this class" });
    expect(props.action.label).toBe("Open class");
  });

  it("names the next class once everything is handed in", () => {
    const props = bannerProps(
      {
        ...usual,
        kind: "all-done",
        nextClassAt: new Date("2026-12-21T12:30:00Z"),
      },
      undefined,
      now,
    );
    expect(props.lead).toBe("The next class is Monday, 6:00 pm.");
  });

  it("greets a student without a class or a course", () => {
    expect(
      bannerProps(
        { kind: "no-class", course, teacher, joinedAt: now, nextClassAt: null },
        undefined,
        now,
      ),
    ).toMatchObject({
      eyebrow: "You joined today",
      title: "Your first class is not up yet",
    });
    expect(bannerProps({ kind: "no-course" }, "College", now)).toMatchObject({
      eyebrow: "College",
      action: { href: "/playgrounds" },
    });
  });
});
