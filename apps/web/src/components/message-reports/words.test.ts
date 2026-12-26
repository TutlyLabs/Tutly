import { describe, expect, it } from "vitest";

import type { Report } from "./words";
import { judgeWords, placeWords, reporterWords } from "./words";

const by = (...names: string[]) =>
  names.map((name) => ({
    reporter: { id: name, name, username: name, image: null },
    reason: null,
    at: new Date(),
  })) satisfies Report["reports"];

describe("the words of a report", () => {
  it("say who reads it", () => {
    const grace = { isCollege: true, name: "Grace Fernandes", others: 0 };
    expect(judgeWords(grace)).toBe(
      "Grace Fernandes at the college reads this.",
    );
    expect(judgeWords({ ...grace, others: 2 })).toBe(
      "Grace Fernandes and 2 more people at the college read this.",
    );
    expect(judgeWords({ ...grace, isCollege: false })).toBe(
      "The people who run Tutly read this.",
    );
  });

  it("say who reported it, and that others did as well", () => {
    expect(reporterWords(by("Meera Joshi"))).toBe("Meera Joshi");
    expect(reporterWords(by("Meera Joshi", "Sana"))).toBe(
      "Meera Joshi and one more",
    );
    expect(reporterWords(by("Meera Joshi", "Sana", "Kabir"))).toBe(
      "Meera Joshi and 2 more",
    );
  });

  it("say where it was written", () => {
    const place = { isDirect: false, name: "Contract Law", people: 104 };
    expect(placeWords({ ...place, between: [] })).toBe(
      "Contract Law, 104 people",
    );
    const between = ["Vikram Shetty", "Sana Thomas"];
    expect(placeWords({ ...place, isDirect: true, between })).toBe(
      "Between Sana and Vikram",
    );
  });
});
