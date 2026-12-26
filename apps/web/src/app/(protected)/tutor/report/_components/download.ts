import { toCsv } from "@/lib/csv";
import { loadWithRetry } from "@/lib/load-with-retry";
import type { RouterOutputs } from "@/trpc/react";

export type ReportStudent = RouterOutputs["reports"]["file"][number];

const HEAD = [
  "Name",
  "Roll number",
  "Mentor",
  "Attended",
  "Classes",
  "Handed in",
  "Assignments",
  "Average mark",
  "Points",
  "Last here",
];

const two = (number: number) => String(number).padStart(2, "0");
/** A file is read on another day, so it never says "yesterday". */
export const sheetDate = (date: Date) =>
  [date.getFullYear(), two(date.getMonth() + 1), two(date.getDate())].join("-");

const rowOf = (student: ReportStudent) => [
  student.person.name,
  student.person.username,
  student.mentor?.name ?? null,
  student.attended,
  student.held,
  student.handedIn,
  student.work,
  student.average,
  student.points,
  student.lastHere && sheetDate(student.lastHere),
];

const fileName = (title: string, ending: string) =>
  `${title.replace(/[^\p{L}\p{N}]+/gu, "-")}-${sheetDate(new Date())}.${ending}`;

export function saveCsv(title: string, students: ReportStudent[]) {
  // The mark at the start tells a sheet that names are in UTF-8.
  const text = `\uFEFF${toCsv([HEAD, ...students.map(rowOf)])}`;
  const url = URL.createObjectURL(
    new Blob([text], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName(title, "csv");
  link.click();
  URL.revokeObjectURL(url);
}

export async function savePdf(title: string, students: ReportStudent[]) {
  const [{ jsPDF }, { autoTable }] = await loadWithRetry(() =>
    Promise.all([import("jspdf"), import("jspdf-autotable")]),
  );
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  doc.setFontSize(13);
  doc.text(`${title}, ${sheetDate(new Date())}`, 10, 12);
  autoTable(doc, {
    head: [HEAD],
    body: students.map((student) => rowOf(student).map((cell) => cell ?? "")),
    startY: 17,
    margin: 10,
    styles: { fontSize: 8, cellPadding: 1.6 },
    headStyles: { fillColor: [23, 24, 28] },
  });
  doc.save(fileName(title, "pdf"));
}
