import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import BookmarksPage from "@/app/(protected)/bookmarks/page";
import NotesPage from "@/app/(protected)/notes/page";

vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("@/lib/use-look", () => ({ useLook: () => "new" }));
vi.mock("@/components/auth/Navigate", () => ({
  Navigate: ({ to }: { to: string }) => to,
}));

describe("the old addresses of Saved", () => {
  it.each([
    ["/notes", NotesPage, "/saved?tab=notes"],
    ["/bookmarks", BookmarksPage, "/saved?tab=bookmarks"],
  ])("%s leads to its tab", (_from, Page, to) => {
    expect(renderToStaticMarkup(<Page />)).toBe(to);
  });
});
