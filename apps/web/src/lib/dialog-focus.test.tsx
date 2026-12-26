// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import { Dialog, DialogContent, DialogTitle } from "@tutly/ui/dialog";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

afterEach(() => document.body.replaceChildren());

async function focusIn(children: React.ReactNode) {
  const place = document.body.appendChild(document.createElement("div"));
  const root = createRoot(place);
  await act(async () =>
    root.render(
      <Dialog open>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>Delete class 52?</DialogTitle>
          {children}
        </DialogContent>
      </Dialog>,
    ),
  );
  const { textContent } = document.activeElement!;
  await act(async () => root.unmount());
  return textContent;
}

it("rests on the safe answer, so that Enter deletes nothing", async () => {
  expect(
    await focusIn(
      <>
        <button>Delete</button>
        <button data-first-focus>Keep it</button>
      </>,
    ),
  ).toBe("Keep it");
});

it("starts at the first button where nothing else is said", async () => {
  expect(
    await focusIn(
      <>
        <button>One</button>
        <button>Two</button>
      </>,
    ),
  ).toBe("One");
});
