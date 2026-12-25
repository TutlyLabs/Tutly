import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { LastClasses } from "@tutly/ui/last-classes";
import { Stepper } from "@tutly/ui/stepper";
import { Trend } from "@tutly/ui/trend";

const show = (element: React.ReactElement) => renderToStaticMarkup(element);

describe("LastClasses", () => {
  it("says in words how each class went, the oldest first", () => {
    const html = show(<LastClasses visits={["THERE", "EARLY", "AWAY"]} />);
    expect(html).toContain('aria-label="Last 3 classes"');
    expect(html).toMatch(/there.*left early.*not there/);
  });

  it("shows nothing for a student without classes", () => {
    expect(show(<LastClasses visits={[]} />)).toBe("");
  });
});

describe("Trend", () => {
  const bar = (key: string, value: number) => ({
    key,
    value,
    words: `Class ${key}: ${value}`,
  });

  it("measures every bar by the highest one", () => {
    const html = show(
      <Trend bars={[bar("1", 50), bar("2", 200)]} from="Class 1" to="2" />,
    );
    expect(html).toContain("height:25%");
    expect(html).toContain("height:100%");
    expect(html).toContain("Class 2: 200");
  });

  it("stays flat when nobody came", () => {
    expect(
      show(<Trend bars={[bar("1", 0)]} from="Class 1" to="1" />),
    ).toContain("height:0%");
  });
});

describe("Stepper", () => {
  const stepper = (value: number) =>
    show(
      <Stepper
        label="Present from"
        unit="min"
        value={value}
        min={5}
        max={600}
        step={5}
        onChange={() => undefined}
      />,
    );
  const button = (html: string, label: string) =>
    new RegExp(`<button[^>]*aria-label="${label}"[^>]*>`).exec(html)![0];

  it("shows the number with its unit", () => {
    expect(stepper(40)).toMatch(/<output[^>]*>40 min<\/output>/);
  });

  it("stops at both ends", () => {
    expect(button(stepper(5), "Less")).toContain("disabled=");
    expect(button(stepper(5), "More")).not.toContain("disabled=");
    expect(button(stepper(600), "More")).toContain("disabled=");
  });
});
