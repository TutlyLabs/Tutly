// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { currentToast } from "@tutly/ui/toast";

import { createQueryClient } from "@/trpc/query-client";

import { BrokenPage } from "./BrokenPage";
import { PageError } from "./PageError";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

let online = false;
const setOnline = (next: boolean) => {
  online = next;
  window.dispatchEvent(new Event(next ? "online" : "offline"));
};

beforeEach(() => {
  online = false;
  vi.spyOn(navigator, "onLine", "get").mockImplementation(() => online);
});
afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

async function show(page: React.ReactNode) {
  const place = document.body.appendChild(document.createElement("div"));
  const root = createRoot(place);
  await act(async () => root.render(page));
  return { words: () => place.textContent ?? "", root };
}

const gone = Object.assign(new Error("Loading chunk 7 failed"), {
  name: "ChunkLoadError",
});

it.each([
  ["a part", (retry: () => void) => <PageError error={{}} onRetry={retry} />],
  [
    "a page",
    (retry: () => void) => <BrokenPage error={gone} onRetry={retry} />,
  ],
])("loads %s by itself when the network is back", async (_name, page) => {
  const retry = vi.fn();
  const { words, root } = await show(page(retry));
  expect(words()).toContain("loads when you are back");
  expect(words()).not.toContain("Try again");
  expect(retry).not.toHaveBeenCalled();

  await act(async () => setOnline(true));
  expect(retry).toHaveBeenCalledOnce();
  expect(words()).toContain("Try again");
  await act(async () => root.unmount());
});

it("does not try a page again by itself that crashed for another reason", async () => {
  const retry = vi.fn();
  const { words, root } = await show(
    <BrokenPage error={new Error("x")} onRetry={retry} />,
  );
  expect(words()).toContain("This page has stopped");
  await act(async () => setOnline(true));
  expect(retry).not.toHaveBeenCalled();
  await act(async () => root.unmount());
});

it("says that a setting was not changed, because it does not wait", async () => {
  const client = createQueryClient();
  const change = () =>
    client
      .getMutationCache()
      .build(client, {
        networkMode: "always",
        mutationFn: () => Promise.reject(new Error("Failed to fetch")),
      })
      .execute(undefined)
      .catch(() => undefined);

  await change();
  expect(currentToast()?.words).toBe("Not changed, you are offline.");
  online = true;
  await change();
  expect(currentToast()?.words).toBe(
    "That did not work. Check your connection.",
  );
});
