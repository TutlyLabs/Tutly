// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { CatchUp } from "./CatchUp";

const box = vi.hoisted(() => ({
  files: {} as object,
  clients: {} as Record<string, unknown>,
  say: (_message: { type: string }) => {},
}));
const listen = vi.hoisted(() => (listener: typeof box.say) => {
  box.say = listener;
  return () => undefined;
});
vi.mock("@codesandbox/sandpack-react", () => ({
  useSandpack: () => ({
    sandpack: {
      files: box.files,
      clients: box.clients,
      environment: "create-react-app",
    },
    listen,
  }),
}));

const first = { "/App.js": { code: "one" } };
const second = { "/App.js": { code: "two" } };
const client = {
  status: "transpiling",
  sandboxSetup: { files: first as object },
  updateSandbox: vi.fn((setup: { files: object }) => {
    client.sandboxSetup = setup;
  }),
};

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("sends what changed during a build, once, when it is over", async () => {
  const root = createRoot(document.createElement("div"));
  const show = () => act(async () => root.render(<CatchUp />));
  const done = () => {
    box.say({ type: "done" });
    vi.runAllTimers();
  };
  Object.assign(box, { files: first, clients: { a: client } });
  await show();
  box.files = second;
  await show();
  // Another one is building already and is asked again when it is done.
  done();
  expect(client.updateSandbox).not.toHaveBeenCalled();
  client.status = "done";
  done();
  expect(client.updateSandbox).toHaveBeenCalledExactlyOnceWith({
    files: second,
    template: "create-react-app",
  });
  done();
  expect(client.updateSandbox).toHaveBeenCalledOnce();
  await act(async () => root.unmount());
});
