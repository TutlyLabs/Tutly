// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { Results } from "./results";
import { ReadTexts } from "./ReadTexts";

const saved: { sittingId: string; points: number }[] = [];
const texts = ["a", "b"].map((id) => ({
  sittingId: id,
  number: 1,
  answer: `Text ${id}`,
  points: null,
  note: null,
}));

vi.mock("@/trpc/react", () => ({
  api: {
    papers: {
      answersToRead: { useQuery: () => ({ data: texts }) },
      giveMarks: {
        useMutation: () => ({
          isPending: false,
          mutate: (
            marks: (typeof saved)[number],
            { onSuccess }: { onSuccess: () => void },
          ) => {
            saved.push(marks);
            onSuccess();
          },
        }),
      },
    },
  },
}));

beforeEach(() => vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true));
afterEach(() => vi.unstubAllGlobals());

const results = {
  parts: [null],
  questions: [
    {
      item: "i1",
      number: 1,
      part: 0,
      points: 100,
      kind: "TEXT",
      text: "Why?",
      sample: null,
    },
  ],
  rows: [{ stand: "handedIn", points: { i1: null } }],
} as unknown as Results;

it("goes on with Enter when a tab or a mark has the focus", () => {
  const page = document.body.appendChild(document.createElement("div"));
  const tab = document.body.appendChild(document.createElement("button"));
  tab.setAttribute("role", "tab");
  const root = createRoot(page);
  act(() =>
    root.render(
      <ReadTexts
        testId="t"
        results={results}
        onChanged={vi.fn()}
        onDone={vi.fn()}
      />,
    ),
  );
  const press = (key: string, target: Element) =>
    act(() => {
      target.dispatchEvent(
        new KeyboardEvent("keydown", { key, bubbles: true }),
      );
    });
  const marks = () => [...page.querySelectorAll("[role=radio]")];

  press("2", tab);
  press("Enter", tab);
  expect(saved).toMatchObject([{ sittingId: "a", points: 50 }]);
  expect(page.textContent).toContain("Text b");

  const last = marks()[2]!;
  act(() => last.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  press("Enter", last);
  expect(saved[1]).toMatchObject({ sittingId: "b", points: 100 });
  act(() => root.unmount());
});
