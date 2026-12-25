import { TRPCClientError } from "@trpc/client";
import { isValidElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { onToast, toast } from "@tutly/ui/toast";

const { sonner } = vi.hoisted(() => ({
  sonner: { custom: vi.fn(), dismiss: vi.fn() },
}));
vi.mock("sonner", () => ({ toast: sonner, Toaster: () => null }));

interface Shown {
  id: string;
  duration: number;
  words: string;
  kind: string;
  detail?: string;
  undo?: () => unknown;
}

/** What stands on the screen: the same id takes the place of the one before. */
function onScreen() {
  const now = new Map<string, Shown>();
  const events = [
    ...sonner.custom.mock.calls.map(([render, options], i) => ({
      order: sonner.custom.mock.invocationCallOrder[i]!,
      show: { ...options, ...(render(options.id) as { props: object }).props },
    })),
    ...sonner.dismiss.mock.calls.map(([id], i) => ({
      order: sonner.dismiss.mock.invocationCallOrder[i]!,
      close: id as string,
    })),
  ].sort((a, b) => a.order - b.order);
  for (const event of events) {
    if ("close" in event) now.delete(event.close as string);
    else now.set(event.show.id, event.show as Shown);
  }
  return [...now.values()];
}
const words = () => onScreen().map((shown) => shown.words);

const refused = (message: string, httpStatus = 409) =>
  new TRPCClientError(message, {
    result: {
      error: { message, code: -1, data: { code: "CONFLICT", httpStatus } },
    },
  });

beforeEach(() => {
  vi.useFakeTimers();
  vi.advanceTimersByTime(60_000);
  sonner.custom.mockClear();
  sonner.dismiss.mockClear();
  return () => vi.useRealTimers();
});

describe("toast", () => {
  it("says the usual things in the same words", () => {
    toast.saved();
    toast.saved("profile");
    toast.copied("link");
    toast.deleted("folder");
    expect(words()).toEqual([
      "Saved",
      "Profile saved",
      "Link copied",
      "Folder deleted",
    ]);
  });

  it("shows the same words once and starts their time again", () => {
    toast.saved();
    toast.saved();
    expect(words()).toEqual(["Saved"]);
    const [first, second] = sonner.custom.mock.calls.map(
      ([, options]) => options.duration as number,
    );
    expect(first).not.toBe(second);
    expect([first, second].every((ms) => Math.abs(ms! - 4_000) <= 1)).toBe(
      true,
    );
  });

  it("gives more time for an undo", () => {
    const undo = vi.fn();
    toast.deleted("class", { undo });
    expect(onScreen()[0]).toMatchObject({ undo });
    expect(onScreen()[0]!.duration).toBeGreaterThanOrEqual(8_000);
  });

  it("turns one message from working into done or failed", () => {
    const upload = toast.working("Uploading");
    upload.say("Uploading: 3 of 5");
    expect(words()).toEqual(["Uploading: 3 of 5"]);
    expect(onScreen()[0]!.duration).toBe(Infinity);
    upload.done("5 files uploaded");
    expect(words()).toEqual(["5 files uploaded"]);

    const other = toast.working("Uploading");
    other.failed("upload the file");
    expect(words()).toEqual([
      "5 files uploaded",
      "Could not upload the file. Try again.",
    ]);
  });

  it("tells the phone about every message", () => {
    const listener = vi.fn();
    const stop = onToast(listener);
    toast.saved();
    toast.check("Choose a class first");
    stop();
    toast.saved();
    expect(listener.mock.calls.flat()).toEqual(["done", "failed"]);
  });

  it("renders something", () => {
    toast.saved();
    const [render] = sonner.custom.mock.calls[0]!;
    expect(isValidElement(render("x"))).toBe(true);
  });
});

describe("a failure", () => {
  it("is shown once when the app and the page both report it", () => {
    const error = refused("This username is taken");
    toast.report(error);
    toast.failed("add the user", error);
    expect(words()).toEqual(["This username is taken"]);
  });

  it("keeps the reason when the page only knows what failed", () => {
    toast.report(refused("This username is taken"));
    toast.failed("add the user");
    expect(words()).toEqual(["This username is taken"]);
  });

  it("names what failed when there is no reason for people", () => {
    toast.report(refused("relation does not exist", 500));
    toast.failed("save the name");
    expect(words()).toEqual(["Could not save the name. Try again."]);
  });

  it("does not hide another one that comes later", () => {
    toast.failed("save the name");
    vi.advanceTimersByTime(1_000);
    toast.failed("delete the class");
    expect(words()).toHaveLength(2);
  });

  it("shows a changing wait only once", () => {
    toast.report(refused("Try again in 9 seconds.", 429));
    vi.advanceTimersByTime(1_000);
    toast.report(refused("Try again in 8 seconds.", 429));
    expect(words()).toEqual(["Try again in 8 seconds."]);
  });

  it("never shows a list of wrong fields, a code or a network error as it is", () => {
    for (const [error, expected] of [
      [refused('[{"path":["title"]}]', 400), "Could not save. Try again."],
      [refused("UNAUTHORIZED", 401), "You were signed out. Sign in again."],
      [
        new TypeError("Failed to fetch"),
        "Could not save. Check your connection.",
      ],
      [new Error("Cannot read x of undefined"), "Could not save. Try again."],
    ] as const) {
      vi.advanceTimersByTime(1_000);
      sonner.custom.mockClear();
      toast.failed("save", error);
      expect(words()).toEqual([expected]);
    }
  });
});
