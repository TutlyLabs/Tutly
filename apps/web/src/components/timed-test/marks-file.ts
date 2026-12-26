import { loadWithRetry } from "@/lib/load-with-retry";

interface Row {
  rollNumber: string;
  name: string;
  section: string | null;
  stand: "handedIn" | "writing" | "absent";
  total: number | null;
  points: Record<string, number | null>;
}

interface Results {
  title: string;
  max: number;
  rows: Row[];
  questions: { item: string; number: number; points: number }[];
}

const marks = (hundredths: number) => hundredths / 100;

/** "AB" is what offices write for somebody who was absent. */
const ABSENT = "AB";

/**
 * One line per student in the order of the roll numbers, a column per question.
 * An empty cell is a question this student did not get.
 */
export function marksTable({ max, rows, questions }: Results) {
  const hasSections = rows.some(({ section }) => section !== null);
  const header = [
    "Roll number",
    "Name",
    ...(hasSections ? ["Section"] : []),
    ...questions.map(({ number, points }) => `Q${number} (${marks(points)})`),
    `Total (${marks(max)})`,
  ];
  const lines = rows.map((row) => [
    row.rollNumber,
    row.name,
    ...(hasSections ? [row.section ?? ""] : []),
    ...questions.map(({ item }) => {
      const points = row.points[item];
      return typeof points === "number" ? marks(points) : "";
    }),
    row.stand === "absent"
      ? ABSENT
      : row.total === null
        ? ""
        : marks(row.total),
  ]);
  return [header, ...lines];
}

/** Letters no file system likes. */
const asFileName = (title: string) =>
  title
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80) || "Test";

export async function downloadMarks(results: Results) {
  const XLSX = await loadWithRetry(() => import("xlsx"));
  // Text stays text, so a name like "=1+1" is never run by a spreadsheet.
  const sheet = XLSX.utils.aoa_to_sheet(marksTable(results));
  sheet["!cols"] = [{ wch: 16 }, { wch: 28 }];
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Marks");
  XLSX.writeFile(book, `${asFileName(results.title)}, marks.xlsx`);
}
