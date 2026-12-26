import { loadWithRetry } from "@/lib/load-with-retry";
import { fileName, saveCsvFile } from "@/lib/save-csv";
import type { RouterOutputs } from "@/trpc/react";
import { dayKeyOf } from "@tutly/utils/engagement";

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

export const rowOf = (student: ReportStudent) => [
  student.person.name,
  student.person.username,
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

export const saveCsv = (title: string, students: ReportStudent[]) =>
  saveCsvFile(title, [HEAD, ...students.map(rowOf)]);

export async function savePdf(title: string, students: ReportStudent[]) {
  const [{ jsPDF }, { autoTable }] = await loadWithRetry(() =>
    Promise.all([import("jspdf"), import("jspdf-autotable")]),
  );
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  doc.setFontSize(13);
  doc.text(`${title}, ${dayKeyOf(new Date())}`, 10, 12);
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
