import { TRPCClientError } from "@trpc/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { currentToast, onToast, toast } from "@tutly/ui/toast";

const words = () => currentToast()?.words;

const refused = (message: string, httpStatus = 409) =>
  new TRPCClientError(message, {
    result: {
      error: { message, code: -1, data: { code: "CONFLICT", httpStatus } },
    },
  });

beforeEach(() => {
  vi.useFakeTimers();
  vi.advanceTimersByTime(60_000);
  return () => vi.useRealTimers();
});

describe("toast", () => {
  it("says the usual things in the same words", () => {
    const said = [
      () => toast.saved(),
      () => toast.saved("mark"),
      () => toast.copied("link"),
      () => toast.deleted("folder"),
    ].map((say) => {
      say();
      return words();
    });
    expect(said).toEqual([
      "Saved",
      "Mark saved",
      "Link copied",
      "Folder deleted",
    ]);
  });

  it("stays four seconds, and eight with something to press", () => {
    const undo = vi.fn();
    toast.saved();
    expect(currentToast()).toMatchObject({ kind: "done", ms: 4_000 });
    toast.deleted("class", { undo });
    expect(currentToast()).toMatchObject({
      ms: 8_000,
      action: { label: "Undo", run: undo },
    });
  });

  it("starts its time again when the same thing happens again", () => {
    toast.saved();
    const first = currentToast()!.turn;
    toast.saved();
    expect(currentToast()!.turn).not.toBe(first);
  });

  it("follows work that goes on, and only closes its own message", () => {
    const work = toast.working("Importing 24 users");
    work.say("Importing users: 10 of 24");
    expect(currentToast()).toMatchObject({
      kind: "working",
      words: "Importing users: 10 of 24",
      ms: null,
    });
    toast.saved();
    work.close();
    expect(words()).toBe("Saved");
    work.say("Importing users: 20 of 24");
    work.close();
    expect(currentToast()).toBeNull();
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
});

describe("a failure", () => {
  it("stays until it is answered when it can be tried again", () => {
    const retry = vi.fn();
    toast.failed("save the name", undefined, retry);
    expect(currentToast()).toMatchObject({
      words: "Could not save the name. Try again.",
      ms: null,
      action: { label: "Try again", run: retry },
    });
  });

  it("keeps the reason when the page only knows what failed", () => {
    toast.report(refused("This username is taken"));
    toast.failed("add the user");
    expect(words()).toBe("This username is taken");
  });

  it("does not borrow the reason of an earlier one", () => {
    toast.report(refused("This username is taken"));
    vi.advanceTimersByTime(1_000);
    toast.failed("save the name");
    expect(words()).toBe("Could not save the name. Try again.");
  });

  it("names what failed when there is no reason for people", () => {
    toast.report(refused("relation does not exist", 500));
    toast.failed("save the name");
    expect(words()).toBe("Could not save the name. Try again.");
  });

  it.each([
    [refused('[{"path":["title"]}]', 400), "Could not save. Try again."],
    [refused("UNAUTHORIZED", 401), "You were signed out. Sign in again."],
    [{ status: 401, message: "Wrong password" }, "Wrong password"],
    [
      new TypeError("Failed to fetch"),
      "Could not save. Check your connection.",
    ],
    ["Failed to fetch", "Could not save. Check your connection."],
    ["This file is too large", "This file is too large"],
    [new Error("Cannot read x of undefined"), "Could not save. Try again."],
    [undefined, "Could not save. Try again."],
  ])("shows only words that are meant for people: %s", (error, expected) => {
    toast.failed("save", error);
    expect(words()).toBe(expected);
  });
});
