import { describe, expect, it } from "vitest";

import type { PastWeek, Standing } from "./words";
import {
  endsText,
  gapText,
  movementText,
  ordinal,
  resultText,
  wayText,
  weekText,
} from "./words";

const standing = (points: number[], own: number, movingUp = 0): Standing => {
  const mine = points[own]!;
  const above = points.filter((one) => one > mine);
  return {
    movingUp,
    me: {
      place: above.length + 1,
      movement: null,
      toNextPlace: above.length ? above[above.length - 1]! - mine : null,
      toMoveUp: movingUp ? Math.max(0, points[movingUp - 1]! - mine) : null,
    },
    rows: points.map((one, index) => ({
      key: String(index),
      name: `P${index + 1}`,
      points: one,
      isMe: index === own,
    })) as Standing["rows"],
  };
};

describe("league words", () => {
  it("counts places", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal)).toEqual([
      "1st",
      "2nd",
      "3rd",
      "4th",
      "11th",
      "12th",
      "13th",
      "21st",
      "22nd",
    ]);
  });

  it("says when the week ends, in India", () => {
    const endsAt = new Date("2026-12-20T18:30:00Z");
    const at = (time: string) => endsText(endsAt, new Date(time));
    expect(at("2026-12-16T06:00:00Z")).toBe("Ends Sunday, 11:59 pm.");
    expect(at("2026-12-20T18:29:00Z")).toBe("Ends today, 11:59 pm.");
    expect(at("2026-12-20T18:31:00Z")).toContain("over");
  });

  it("says what is missing to the next place and to move up", () => {
    expect(gapText(standing([50, 44, 30, 29, 10], 2, 2))).toBe(
      "14 points behind P2. 14 points to the top 2.",
    );
    expect(gapText(standing([50, 44, 30], 1, 2))).toBe(
      "6 points behind P1. You would move up.",
    );
    expect(gapText(standing([50, 49, 30], 0))).toBe("1 point ahead of P2.");
    expect(gapText(standing([50, 50, 30], 1))).toBe("You share first place.");
    expect(gapText(standing([50, 40, 40, 30], 2))).toBe("10 points behind P1.");
  });

  it("tells movement only when there was some", () => {
    expect(movementText(null, 26)).toBe("of 26");
    expect(movementText(0, 26)).toBe("of 26");
    expect(movementText(1, 26)).toBe("of 26, up 1 place");
    expect(movementText(-3, 26)).toBe("of 26, down 3 places");
  });

  it("sums up a finished week", () => {
    const week = {
      weekKey: "2026-12-14",
      tier: { level: 1, name: "Bronze" },
      place: 3,
      points: 52,
      groupSize: 26,
      movedUpTo: { level: 2, name: "Silver" },
    } satisfies PastWeek;
    expect(resultText(week)).toBe(
      "You came 3rd of 26 with 52 points and moved up to Silver.",
    );
    expect(resultText({ ...week, movedUpTo: null })).toContain("52 points.");
    expect(resultText({ ...week, place: null, points: 1 })).toBe(
      "You had 1 point, without a place.",
    );
    expect(weekText(week.weekKey)).toBe("Week of 14 December");
  });

  it("does not promise points for attendance at once", () => {
    const way = { kind: "CLASS_ATTENDED" as const, points: 10, perDay: null };
    expect(wayText({ ...way, countsThisWeek: false }).name).toContain(
      "once it is recorded",
    );
  });
});
