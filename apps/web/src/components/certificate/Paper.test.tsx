import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { courseWords, Paper } from "./Paper";

const paper = {
  number: "7F3K-92QD",
  studentName: "Ananya Rao",
  courseTitle: "Python Foundations",
  college: "Northfield",
  instructor: "Lakshmi Iyer",
  signer: null,
  classes: 22,
  assignments: 12,
  allMarked: true,
  finishedAt: new Date("2026-06-11T20:00:00Z"),
};

describe("a certificate", () => {
  it("says only what is true about the course", () => {
    expect(courseWords(paper)).toBe(
      "22 classes and 12 assignments, each marked.",
    );
    expect(courseWords({ ...paper, allMarked: false })).toBe(
      "22 classes and 12 assignments.",
    );
    expect(courseWords({ classes: 0, assignments: 1, allMarked: true })).toBe(
      "1 assignment, marked.",
    );
  });

  it("carries the day in India, the number and its code", () => {
    const html = renderToStaticMarkup(<Paper paper={paper} />);
    expect(html).toContain("12 June 2026");
    expect(html).toContain("7F3K-92QD");
    expect(html).toContain("/figures/crest.webp");
    expect(html).toContain("data:image/svg+xml,");
  });

  it("names whom the college has sign, otherwise the instructor", () => {
    const signer = "Dr. Meera Rao, Principal";
    const html = renderToStaticMarkup(<Paper paper={{ ...paper, signer }} />);
    expect(html).toContain(signer);
    expect(html).not.toContain("Lakshmi Iyer");
    expect(renderToStaticMarkup(<Paper paper={paper} />)).toContain(
      "Lakshmi Iyer",
    );
  });

  it("shows the college's own logo and works without a college", () => {
    const logo = "https://files.example/logo.png";
    expect(renderToStaticMarkup(<Paper paper={paper} logo={logo} />)).toContain(
      logo,
    );
    const alone = { ...paper, college: null, instructor: null };
    const html = renderToStaticMarkup(<Paper paper={alone} />);
    expect(html).not.toContain("with Tutly");
    expect(html).not.toContain("Instructor");
  });
});
