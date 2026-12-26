// @vitest-environment happy-dom
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import CodeEditor from "./CodeEditor";
import type { OpenedExercise } from "./use-code-run";
import { type SavedCode, useSavedCode, whereCodeIs } from "./use-saved-code";

const saved: { language: string; codes: Record<string, string> }[] = [];
vi.mock("@/trpc/react", () => ({
  api: {
    exercises: {
      saveCode: {
        useMutation: () => ({
          mutateAsync: async (input: (typeof saved)[number]) => {
            saved.push(input);
            return { status: "SAVED", version: saved.length };
          },
        }),
      },
    },
    useUtils: () => ({}),
  },
}));

const exercise = {
  id: "e1",
  languages: ["c", "python", "java"],
  usualLanguage: "python",
  starters: { c: "int main;", python: "print()", java: "class Main {}" },
  saved: null,
} as unknown as OpenedExercise;

let root: Root;
let code: SavedCode;
const onCode = (now: SavedCode) => void (code = now);

function Page() {
  const code = useSavedCode(exercise, exercise.languages, () => undefined);
  useEffect(() => onCode(code));
  return (
    <CodeEditor
      language={code.language}
      value={code.code}
      onChange={code.write}
      label="Your code"
    />
  );
}

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  localStorage.clear();
  saved.length = 0;
  root = createRoot(document.createElement("div"));
  await act(async () => root.render(<Page />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("starts in the language of the teacher, with its starter code", () => {
  expect(code).toMatchObject({
    language: "python",
    code: "print()",
    isStarter: true,
  });
});

it("keeps the code of each language when another one is chosen", async () => {
  await act(async () => code.write("print(1)"));
  await act(async () => code.choose("java"));
  expect(code).toMatchObject({ language: "java", code: "class Main {}" });
  await act(async () => code.write("class Main { }"));
  await act(async () => code.choose("python"));
  expect(code).toMatchObject({ language: "python", code: "print(1)" });

  await act(async () => vi.advanceTimersByTimeAsync(5000));
  expect(saved.at(-1)).toMatchObject({
    language: "python",
    // Only what somebody wrote, so a new starter still reaches everybody else.
    codes: { python: "print(1)", java: "class Main { }" },
  });
  expect(saved.at(-1)?.codes).not.toHaveProperty("c");
});

it("knows where the code is when the server cannot be asked", async () => {
  expect(whereCodeIs("e1")).toBe("");
  await act(async () => code.write("print(1)"));
  expect(whereCodeIs("e1")).toBe("What you wrote is kept on this device.");
  await act(async () => vi.advanceTimersByTimeAsync(5000));
  expect(whereCodeIs("e1")).toBe("Your code is saved.");
});

it("goes back to the starter code, and remembers the language", async () => {
  await act(async () => code.write("print(1)"));
  await act(async () => code.reset());
  expect(code).toMatchObject({ code: "print()", isStarter: true });
  await act(async () => code.choose("java"));
  await act(async () => root.unmount());
  root = createRoot(document.createElement("div"));
  await act(async () => root.render(<Page />));
  expect(code.language).toBe("java");
});
