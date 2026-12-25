import type { ReactElement, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { matchReport } from "@tutly/utils/attendance";

const buttons = vi.hoisted(
  () => [] as { label: string; onClick?: () => void }[],
);
vi.mock("@tutly/ui/button", () => ({
  Button: (props: {
    children: ReactNode;
    "aria-label"?: string;
    onClick?: () => void;
  }): ReactElement => {
    const label = props["aria-label"] ?? [props.children].flat().join("");
    buttons.push({ label, onClick: props.onClick });
    return <button>{props.children}</button>;
  },
}));
vi.mock("@tutly/ui/input", () => ({ Input: () => null }));

import OpenNames from "./OpenNames";

const students = [
  {
    username: "24DIT05012",
    name: "Rohan Mehta",
    email: null,
    isStaff: false,
  },
];
const lines = [{ name: "rohan mehta", minutes: 41 }];

function show(placed: { name: string; username: string }[]) {
  buttons.length = 0;
  const onPlace = vi.fn();
  const onUndo = vi.fn();
  const { open } = matchReport(lines, students, [], placed);
  const page = renderToStaticMarkup(
    <OpenNames {...{ names: open, placed, students, onPlace, onUndo }} />,
  );
  const press = (label: string) =>
    buttons.find((button) => button.label === label)?.onClick?.();
  return { page, press, onPlace, onUndo };
}

describe("names that match no student", () => {
  it("offers the student who fits", () => {
    const { page, press, onPlace } = show([]);
    expect(page).toContain("1 name matches no student");
    expect(page).toContain("41 min");
    press("It is Rohan Mehta (24DIT05012)");
    expect(onPlace).toHaveBeenCalledWith("rohan mehta", "24DIT05012");
  });

  it("keeps a placed name in sight, with a way back", () => {
    const { page, press, onUndo } = show([
      { name: "rohan mehta", username: "24DIT05012" },
    ]);
    expect(page).toContain("Every name is placed");
    expect(page).toContain("Rohan Mehta");
    press("Undo rohan mehta");
    expect(onUndo).toHaveBeenCalledWith("rohan mehta");
  });

  it("says nothing when there is nothing to do", () => {
    const nothing = { names: [], placed: [], students };
    expect(
      renderToStaticMarkup(
        <OpenNames {...nothing} onPlace={vi.fn()} onUndo={vi.fn()} />,
      ),
    ).toBe("");
  });
});
