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
  const { role, textContent } = document.activeElement!;
  await act(async () => root.unmount());
  return role === "dialog" ? "the window" : textContent;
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

it("rests on the window, so that nothing in it looks chosen", async () => {
  expect(await focusIn(<button>Split evenly</button>)).toBe("the window");
});
