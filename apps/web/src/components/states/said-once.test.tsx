// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { currentToast, toast } from "@tutly/ui/toast";

import { PageError } from "./PageError";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

beforeEach(() => {
  vi.useFakeTimers();
  vi.advanceTimersByTime(60_000);
});
afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

async function show(code: string) {
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(<PageError error={{ data: { code } }} onRetry={vi.fn()} />),
  );
  await act(async () => root.unmount());
}

it.each(["NOT_FOUND", "INTERNAL_SERVER_ERROR"])(
  "takes the message back when the page itself says it, after %s",
  async (code) => {
    toast.report("Course not found");
    expect(currentToast()?.words).toBe("Course not found");
    await show(code);
    expect(currentToast()).toBeNull();
  },
);

it("leaves everything else that was said", async () => {
  toast.report("Course not found");
  toast.failed("save the name");
  await show("NOT_FOUND");
  expect(currentToast()?.words).toContain("save the name");

  toast.report("This username is taken");
  vi.advanceTimersByTime(1_000);
  await show("NOT_FOUND");
  expect(currentToast()?.words).toBe("This username is taken");
});
