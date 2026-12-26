import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { BrokenPage } from "./BrokenPage";
import { PageError } from "./PageError";

const page = (code?: string) =>
  renderToStaticMarkup(
    <PageError error={code ? { data: { code } } : {}} onRetry={vi.fn()} />,
  );

describe("a page that did not load", () => {
  it.each(["NOT_FOUND", "FORBIDDEN", "BAD_REQUEST"])(
    "offers a way home after %s, trying again would not help",
    (code) => {
      expect(page(code)).toContain("There is nothing here");
      expect(page(code)).not.toContain("Try again");
    },
  );

  it.each(["INTERNAL_SERVER_ERROR", "TOO_MANY_REQUESTS", undefined])(
    "can be tried again after %s",
    (code) => {
      expect(page(code)).toContain("Try again");
      expect(page(code)).not.toContain("There is nothing here");
    },
  );
});

describe("a page that crashed", () => {
  const crash = (digest?: string) =>
    renderToStaticMarkup(
      <BrokenPage
        error={Object.assign(new Error("secret detail"), { digest })}
        onRetry={vi.fn()}
      />,
    );

  it("tells the number of the error, and never what went wrong inside", () => {
    expect(crash("1234")).toContain("tell us this number: 1234");
    expect(crash()).not.toContain("number");
    expect(crash("1234")).not.toContain("secret detail");
  });
});
