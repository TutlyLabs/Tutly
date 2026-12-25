import { expect, it } from "vitest";

import { byDay } from "./days";

it("groups by the day in India, not by the one of the browser", () => {
  const at = (time: string) => new Date(`2026-12-${time}Z`);
  // 19:00 in UTC is half past midnight in India.
  const items = [
    at("24T20:00"),
    at("24T19:00"),
    at("24T10:00"),
    at("23T08:00"),
  ];
  expect(byDay(items, (date) => date).map(({ items }) => items.length)).toEqual(
    [2, 1, 1],
  );
});
