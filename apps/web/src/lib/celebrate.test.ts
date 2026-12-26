import { beforeEach, describe, expect, it, vi } from "vitest";

import { celebrate } from "@tutly/ui/celebrate";

/** Just enough of a page to see what moves. */
function fakeElement(children: object[] = []) {
  const element = {
    isConnected: true,
    offsetWidth: 40,
    offsetHeight: 40,
    style: {},
    children,
    animate: vi.fn(() => ({
      finished: new Promise(() => undefined),
      cancel: vi.fn(),
    })),
    append: vi.fn(),
    remove: vi.fn(),
    setAttribute: vi.fn(),
    querySelector: () => null,
    querySelectorAll: () => [],
  };
  return element as typeof element & HTMLElement;
}

let calm = false;
let minutes = 0;

beforeEach(() => {
  calm = false;
  vi.useFakeTimers();
  // Later than every test before, whose moment would still count as moving.
  vi.setSystemTime(Date.now() + ++minutes * 60_000);
  vi.stubGlobal("window", { matchMedia: () => ({ matches: calm }) });
  vi.stubGlobal("getComputedStyle", () => ({ position: "static" }));
  vi.stubGlobal("document", {
    createElement: () => fakeElement(),
    createElementNS: () => fakeElement(),
  });
  return () => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  };
});

describe("celebrate", () => {
  it("lets only the greatest of several moments move", () => {
    const [passed, handedIn, badge] = [
      fakeElement(),
      fakeElement(),
      fakeElement(),
    ];
    celebrate("passed", passed);
    celebrate("badge", badge);
    celebrate("handedIn", handedIn);
    vi.advanceTimersByTime(100);
    expect(badge.append).toHaveBeenCalledOnce();
    expect(passed.animate).not.toHaveBeenCalled();
    expect(handedIn.animate).not.toHaveBeenCalled();
  });

  it("does not start a second one while one is moving", () => {
    const [first, second, third] = [
      fakeElement(),
      fakeElement(),
      fakeElement(),
    ];
    celebrate("handedIn", first);
    vi.advanceTimersByTime(300);
    celebrate("passed", second);
    vi.advanceTimersByTime(1_000);
    expect(first.animate).toHaveBeenCalled();
    expect(second.animate).not.toHaveBeenCalled();
    celebrate("passed", third);
    vi.advanceTimersByTime(100);
    expect(third.animate).toHaveBeenCalled();
  });

  it("does nothing for people who asked for less motion", () => {
    calm = true;
    const element = fakeElement();
    celebrate("day", element);
    vi.advanceTimersByTime(100);
    expect(element.append).not.toHaveBeenCalled();
  });

  it("does nothing when the element is gone by then", () => {
    const element = fakeElement();
    celebrate("passed", element);
    Object.assign(element, { isConnected: false });
    vi.advanceTimersByTime(100);
    expect(element.animate).not.toHaveBeenCalled();
  });
});
