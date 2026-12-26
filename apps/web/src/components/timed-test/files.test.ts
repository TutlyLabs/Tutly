import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";

import { marksTable } from "./marks-file";
import { readQuestionFile } from "./read-file";

const fileOf = (name: string, bytes: Uint8Array | string) =>
  new File([bytes as BlobPart], name);

const sheetOf = (...sheets: (string | number)[][][]) => {
  const book = XLSX.utils.book_new();
  sheets.forEach((rows, index) =>
    XLSX.utils.book_append_sheet(
      book,
      XLSX.utils.aoa_to_sheet(rows),
      `Sheet ${index + 1}`,
    ),
  );
  return new Uint8Array(
    XLSX.write(book, { type: "array", bookType: "xlsx" }) as ArrayBuffer,
  );
};

const QUESTIONS = [
  ["Question", "Option A", "Option B", "Answer", "Marks"],
  ["2 + 2?", 3, 4, "B", 0.5],
  ["Broken?", "yes", "no", "", 1],
];
const document = (text: string) =>
  `<w:document xmlns:w="x"><w:body>${text
    .split("\n")
    .map((line) => `<w:p><w:r><w:t>${line}</w:t></w:r></w:p>`)
    .join("")}</w:body></w:document>`;
const wordOf = (text: string) =>
  zipSync({ "word/document.xml": strToU8(document(text)) });
const TEXT = "1. Is it?\nA) yes\nB) no\nAnswer: A";

describe("a file of questions", () => {
  it("is read from Excel, with numbers as they are shown", async () => {
    const { questions } = await readQuestionFile(
      fileOf(
        "unit 1.xlsx",
        sheetOf(QUESTIONS, [
          ["Roll", "Name"],
          ["1", "Asha"],
        ]),
      ),
    );
    expect(questions).toHaveLength(2);
    expect(questions[0]?.question).toMatchObject({
      points: 50,
      content: {
        body: { options: [{ text: "3" }, { text: "4" }] },
        answer: { right: ["2"] },
      },
    });
    expect(questions[1]).toMatchObject({
      where: "Sheet 1, row 3",
      repair: "CHOOSE",
    });
  });

  it("is read from Word, text and an archive of both", async () => {
    const files = { "a/one.docx": wordOf(TEXT), "two.txt": strToU8(TEXT) };
    const inZip = zipSync({ ...files, "__MACOSX/two.txt": strToU8("x") });
    for (const [name, bytes, count] of [
      ["one.DOCX", files["a/one.docx"], 1],
      ["two.txt", files["two.txt"], 1],
      ["all.zip", inZip, 2],
    ] as const) {
      const { questions } = await readQuestionFile(fileOf(name, bytes));
      expect(questions.map(({ problems }) => problems)).toEqual(
        Array(count).fill([]),
      );
    }
    const { questions } = await readQuestionFile(fileOf("all.zip", inZip));
    expect(questions.map(({ where }) => where)).toEqual([
      "one.docx, line 1",
      "two.txt, line 1",
    ]);
  });

  it.each([
    ["scan.pdf", "%PDF", "copy its text"],
    ["old.doc", "x", "Save it as .docx"],
    ["photo.png", "x", "can be read"],
    ["broken.docx", "not a zip", "may be damaged"],
    ["letter.txt", "Dear all,\nhello", "No question was found"],
    ["empty.xlsx", sheetOf([[]]), "empty"],
  ])("says what to do with %s", async (name, bytes, words) => {
    const { questions } = await readQuestionFile(fileOf(name, bytes));
    expect(questions).toHaveLength(1);
    expect(questions[0]?.problems[0]).toContain(words);
  });
});

describe("the file with the marks", () => {
  it("has half marks, absent students and questions not everybody got", () => {
    const table = marksTable({
      title: "Unit test",
      max: 150,
      questions: [
        { item: "a", number: 1, points: 50 },
        { item: "b", number: 2, points: 100 },
      ],
      rows: [
        {
          rollNumber: "21A501",
          name: "Rao, Asha",
          section: null,
          stand: "handedIn",
          total: 50,
          points: { a: 50, b: 0 },
        },
        {
          rollNumber: "21A502",
          name: "Bilal",
          section: null,
          stand: "absent",
          total: null,
          points: {},
        },
      ],
    });
    expect(table).toEqual([
      ["Roll number", "Name", "Q1 (0.5)", "Q2 (1)", "Total (1.5)"],
      ["21A501", "Rao, Asha", 0.5, 0, 0.5],
      ["21A502", "Bilal", "", "", "AB"],
    ]);
  });
});
