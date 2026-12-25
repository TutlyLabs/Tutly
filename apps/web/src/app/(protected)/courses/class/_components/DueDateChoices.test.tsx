import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { indiaDay } from "@/lib/due-date";

import { DueDateChoices } from "./DueDateChoices";

const chosen = (value: string | undefined) =>
  [
    ...renderToStaticMarkup(
      <DueDateChoices value={value} onChange={() => undefined} />,
    ).matchAll(/aria-pressed="true"[^>]*>([^<]+)</g),
  ].map((match) => match[1]);

describe("DueDateChoices", () => {
  it("chooses nothing for a new assignment", () => {
    expect(chosen(undefined)).toEqual([]);
    expect(chosen("")).toEqual([]);
  });

  it("marks the choice that matches the date", () => {
    expect(chosen(indiaDay(new Date(), 7))).toEqual(["In a week"]);
    expect(chosen(indiaDay(new Date(), 5))).toEqual([]);
  });
});
