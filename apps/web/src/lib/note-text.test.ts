import { describe, expect, it } from "vitest";

import { noteText } from "./note-text";

const text = (words: string) => ({ type: "text", text: words });
const paragraph = (...content: object[]) => ({ type: "paragraph", content });

describe("noteText", () => {
  it("reads the words, the times and nothing of the structure", () => {
    const list = {
      type: "bulletList",
      content: ["one", "two"].map((item) => ({
        type: "listItem",
        content: [paragraph(text(item))],
      })),
    };
    expect(
      noteText({
        description: null,
        descriptionJson: {
          type: "doc",
          content: [
            paragraph(
              { type: "videoTime", attrs: { second: 212 } },
              text(" Copy the "),
              text("old"),
              text(" list"),
            ),
            { type: "image", attrs: { src: "https://example.test/a.png" } },
            list,
          ],
        },
      }),
    ).toBe("3:32 Copy the old list one two");
  });

  it("reads notes from before the editor", () => {
    expect(
      noteText({
        description: "# Joins\n\n**Hash** joins <br> are fast",
        descriptionJson: null,
      }),
    ).toBe("Joins Hash joins are fast");
    expect(noteText({ description: null, descriptionJson: null })).toBe("");
  });
});
