import { toCsv } from "@/lib/csv";
import { loadWithRetry } from "@/lib/load-with-retry";
import type { RouterOutputs } from "@/trpc/react";
import { dayKeyOf } from "@tutly/utils/engagement";

export type ReportStudent = RouterOutputs["reports"]["file"][number];
type DepartmentStudent = RouterOutputs["reports"]["departmentFile"][number];

type Cell = string | number | null;

/** Everybody in one table, for a sheet and for paper. */
interface Table {
  head: string[];
  rows: Cell[][];
}

const HEAD = [
  "Name",
  "Roll number",
  "Section",
  "Mentor",
  "Attended",
  "Classes",
  "Handed in",
  "Assignments",
  "Average mark",
  "Points",
  "Last here",
];

export const rowOf = (student: ReportStudent) => [
  student.person.name,
  student.person.username,
  student.section,
  student.mentor?.name ?? null,
  student.attended,
  student.held,
  student.handedIn,
  student.work,
  student.average,
  student.points,
  // A file is read on another day, so it never says "yesterday".
  student.lastHere && dayKeyOf(student.lastHere),
];

export const courseTable = (students: ReportStudent[]): Table => ({
  head: HEAD,
  rows: students.map(rowOf),
});

export const departmentTable = (students: DepartmentStudent[]): Table => ({
  head: [
    "Name",
    "Roll number",
    "Semester",
    "Section",
    "Attended, all courses",
    "Classes, all courses",
    "Last here",
  ],
  rows: students.map((student) => [
    student.person.name,
    student.person.username,
    student.semester,
    student.section,
    student.attended,
    student.held,
    student.lastHere && dayKeyOf(student.lastHere),
  ]),
});

const fileName = (title: string, ending: string) =>
  `${title.replace(/[^\p{L}\p{N}]+/gu, "-")}-${dayKeyOf(new Date())}.${ending}`;

export function saveCsv(title: string, { head, rows }: Table) {
  // The mark at the start tells a sheet that names are in UTF-8.
  const text = `\uFEFF${toCsv([head, ...rows])}`;
  const url = URL.createObjectURL(
    new Blob([text], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName(title, "csv");
  link.click();
  URL.revokeObjectURL(url);
}

export async function savePdf(title: string, { head, rows }: Table) {
  const [{ jsPDF }, { autoTable }] = await loadWithRetry(() =>
    Promise.all([import("jspdf"), import("jspdf-autotable")]),
  );
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  doc.setFontSize(13);
  doc.text(`${title}, ${dayKeyOf(new Date())}`, 10, 12);
  autoTable(doc, {
    head: [head],
    body: rows.map((row) => row.map((cell) => cell ?? "")),
    startY: 17,
    margin: 10,
    styles: { fontSize: 8, cellPadding: 1.6 },
    headStyles: { fillColor: [23, 24, 28] },
  });
  doc.save(fileName(title, "pdf"));
}
