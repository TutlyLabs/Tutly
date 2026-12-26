// @vitest-environment happy-dom
import { act, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { CodeRun } from "@tutly/utils/code-run";

import { type ExerciseHandle, Workbench } from "./Exercise";
import type { OpenedExercise } from "./use-code-run";

const saved: unknown[] = [];
const runs: CodeRun[] = [];

vi.mock("@tutly/hooks", () => ({ useIsMobile: () => true }));
// The editor has tests of its own.
vi.mock("@/lib/lazy", () => ({
  lazy: () =>
    function Editor({
      value,
      onChange,
      onHandIn,
    }: {
      value: string;
      onChange: (text: string) => void;
      onHandIn?: () => void;
    }) {
      return (
        <button
          type="button"
          data-code={value}
          data-has-hand-in={onHandIn !== undefined}
          onClick={() => onChange("console.log(3)")}
        />
      );
    },
}));
vi.mock("@/lib/code-runner", () => ({
  runsInBrowser: () => true,
  stopInBrowser: () => undefined,
  readTables: () => Promise.resolve(null),
  runInBrowser: async (run: CodeRun) => {
    runs.push(run);
    return {
      status: "DONE",
      results: run.tests.map(({ id, expected }) => ({
        id,
        outcome: expected === undefined ? "RAN" : "PASSED",
        stdout: "what it printed",
        ...(run.language === "sql" && {
          table: { columns: ["name"], rows: [["Asha"]] },
        }),
      })),
    };
  },
}));
vi.mock("@/trpc/react", () => {
  const mutation = { mutateAsync: async () => ({}), isPending: false };
  return {
    api: {
      useUtils: () => ({}),
      exercises: {
        saveCode: {
          useMutation: () => ({
            mutateAsync: async (input: unknown) => {
              saved.push(input);
              return { status: "SAVED", version: saved.length };
            },
          }),
        },
        run: { useMutation: () => mutation },
        handIn: { useMutation: () => mutation },
        attempt: { useQuery: () => ({ data: undefined }) },
      },
    },
  };
});

const exercise = {
  id: "e1",
  title: "Add the numbers",
  details: "",
  detailsJson: null,
  kind: "PROGRAM",
  languages: ["javascript"],
  usualLanguage: "javascript",
  signature: null,
  compare: { by: "lines" },
  topics: ["Lists"],
  difficulty: "EASY",
  readWith: null,
  starters: { javascript: "" },
  limits: {
    javascript: { timeMs: 2000, memoryMb: 128, outputKb: 256 },
  },
  examples: [
    { id: "t1", number: 1, input: "1 2", expected: "3", points: 1, note: null },
  ],
  hiddenTests: 2,
  points: 3,
  tables: null,
  maxAttempts: null,
  canEdit: false,
  canHandIn: true,
  endsAt: null,
  results: "all",
  saved: null,
  attempts: [{ id: "a1", number: 1, handedInAt: new Date(), state: "WAITING" }],
} as unknown as OpenedExercise;

let root: Root;
let place: HTMLElement;
const handle = createRef<ExerciseHandle>();
const inAnHour = () => new Date(Date.now() + 3_600_000);

const show = (
  changes: Partial<OpenedExercise>,
  props: Partial<Parameters<typeof Workbench>[0]> = {},
) =>
  act(async () =>
    root.render(
      <Workbench
        ref={handle}
        exercise={{ ...exercise, ...changes }}
        languages={["javascript"]}
        {...props}
      />,
    ),
  );
const button = (name: string) =>
  [...place.querySelectorAll("button")].find(
    ({ textContent }) => textContent.trim() === name,
  );
const press = (name: string) => act(async () => button(name)!.click());
const editor = () => place.querySelector<HTMLElement>("[data-code]")!;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  localStorage.clear();
  saved.length = 0;
  runs.length = 0;
  place = document.createElement("div");
  document.body.replaceChildren(place);
  root = createRoot(place);
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("on its own page", () => {
  it("has a hand-in, the list of them and the facts", async () => {
    await show({});
    expect(button("Hand in")).toBeDefined();
    expect(place.textContent).toContain("Hand-ins");
    expect(place.textContent).toContain("Easy");
    expect(editor().dataset.hasHandIn).toBe("true");
    await press("Run");
    expect(place.textContent).toContain("Ready to hand in");
    expect(button("Run")!.closest("footer")).not.toBeNull();
  });
});

describe("with every test hidden", () => {
  it("opens at the own input, and counts nothing", async () => {
    await show({ examples: [] });
    const result = () =>
      place.querySelector("[aria-label=Result]")!.textContent;
    expect(result()).toContain("Your own input");
    expect(result()).toContain("They run when you hand in.");
    await press("Run");
    expect(runs[0]!.tests).toEqual([{ id: "own", stdin: "" }]);
    expect(result()).toContain("It ran");
    expect(result()).not.toMatch(/tests? pass/);
  });
});

describe("a query with every test hidden", () => {
  it("runs on the empty tables, and says so", async () => {
    const tables = "CREATE TABLE people (name TEXT);";
    await show(
      { kind: "SQL", languages: ["sql"], examples: [], tables },
      { languages: ["sql"], endsAt: inAnHour(), testName: "Unit test 2" },
    );
    const result = () =>
      place.querySelector("[aria-label=Result]")!.textContent;
    expect(result()).toContain("Press Run to see your rows.");
    await press("Run");
    expect(runs[0]!.tests).toEqual([{ id: "own", setup: tables }]);
    expect(result()).toContain("It ran");
    expect(result()).toContain("Your rows");
    expect(result()).toContain("They run when Unit test 2 ends.");
    expect(result()).not.toMatch(/tests? pass/);
  });
});

describe("inside a test", () => {
  it("has only Run, and what the test says above the title", async () => {
    await show(
      {},
      {
        endsAt: inAnHour(),
        testName: "Unit test 2",
        intro: <p>Question 3 of 5</p>,
      },
    );
    // The test has a bar of its own at the bottom of a phone.
    expect(place.querySelector("footer")).toBeNull();
    expect(button("Run")!.closest("[aria-label='Your code']")).not.toBeNull();
    expect(button("Hand in")).toBeUndefined();
    expect(place.textContent).not.toContain("Hand-ins");
    expect(place.textContent).not.toContain("Easy");
    expect(place.textContent).toContain("Question 3 of 5Add the numbers");
    expect(editor().dataset.hasHandIn).toBe("false");
    await press("Run");
    expect(place.textContent).toContain("These tests pass");
    expect(place.textContent).toContain(
      "2 more tests run when Unit test 2 ends",
    );
    expect(place.textContent).not.toContain("Ready to hand in");
  });

  it("knows it from the server as well", async () => {
    await show({ endsAt: inAnHour() });
    expect(button("Hand in")).toBeUndefined();
  });

  it("compares nothing without results, and shows what was printed", async () => {
    await show(
      { results: "none" },
      { endsAt: inAnHour(), testName: "Unit test 2" },
    );
    await press("Run");
    expect(runs[0]!.tests).toEqual([{ id: "t1", stdin: "1 2" }]);
    const result = place.querySelector("[aria-label=Result]")!.textContent;
    expect(result).toContain("It ran");
    expect(result).toContain("How many pass is shown after Unit test 2.");
    expect(result).toContain("what it printed");
    expect(result).not.toContain("Expected");
    expect(result).not.toMatch(/tests? pass(es)?$|of 1 test/);
  });

  it("shows only the own rows of a query", async () => {
    await show(
      { results: "none", kind: "SQL", languages: ["sql"], saved: null },
      { endsAt: inAnHour(), languages: ["sql"] },
    );
    await press("Run");
    const result = place.querySelector("[aria-label=Result]")!.textContent;
    expect(result).toContain("It ran");
    expect(result).toContain("Your rows");
    expect(result).not.toContain("Own input");
    expect(result).not.toContain("Expected");
  });

  it("shows no rows to compare with before the first run", async () => {
    const [example] = exercise.examples;
    await show(
      {
        results: "none",
        kind: "SQL",
        languages: ["sql"],
        examples: [{ ...example!, expected: undefined }],
      },
      { endsAt: inAnHour(), languages: ["sql"] },
    );
    const result = place.querySelector("[aria-label=Result]")!.textContent;
    expect(result).toContain("Press Run to see your rows.");
    expect(result).not.toContain("Expected");
  });

  it("tells when everything typed has arrived", async () => {
    await show({}, { endsAt: inAnHour() });
    await act(async () => editor().click());
    expect(saved).toEqual([]);
    let arrived: boolean | undefined;
    await act(async () => {
      arrived = await handle.current!.flush();
    });
    expect(arrived).toBe(true);
    expect(saved).toMatchObject([{ codes: { javascript: "console.log(3)" } }]);
  });
});
