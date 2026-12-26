import { describe, expect, it } from "vitest";

import { excerpt, notePictures, noteText } from "./note-text";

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

  it("leaves out the names of files, which stand below it", () => {
    const file = { fileId: "1", name: "sheet.pdf", kind: "FILE", size: 1 };
    const content = [
      paragraph(text("See the sheet")),
      { ...paragraph(text("sheet.pdf")), attrs: { noteFile: file } },
    ];
    expect(
      noteText({
        description: null,
        descriptionJson: { type: "doc", content },
      }),
    ).toBe("See the sheet");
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

describe("a note in a list", () => {
  it("knows its pictures, however deep they stand", () => {
    const image = (src: string) => ({ type: "image", attrs: { src } });
    const item = { type: "listItem", content: [image("/b.png")] };
    expect(
      notePictures({
        type: "doc",
        content: [
          image("/a.png"),
          { type: "bulletList", content: [item] },
          { type: "image", attrs: {} },
        ],
      }),
    ).toEqual(["/a.png", "/b.png"]);
    expect(notePictures(null)).toEqual([]);
  });

  it("begins near the hit when that stands far behind", () => {
    const far = `${"word ".repeat(40)}Pythagoras and more`;
    expect(excerpt(far, "pythagoras")).toMatch(/^… (word ){7,8}Pythagoras/);
    expect(excerpt("Pythagoras first", "pythagoras")).toBe("Pythagoras first");
    expect(excerpt(far, "")).toBe(far);
    expect(excerpt(far, "nowhere")).toBe(far);
  });
});
