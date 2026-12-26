import { loadWithRetry } from "@/lib/load-with-retry";
import { fileName, saveCsvFile } from "@/lib/save-csv";
import { capital, dayName } from "@/lib/when";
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
  student.lastHere && capital(dayName(student.lastHere)),
];

export const saveCsv = (title: string, students: ReportStudent[]) =>
  saveCsvFile(title, [HEAD, ...students.map(rowOf)]);

export async function savePdf(title: string, students: ReportStudent[]) {
  const [{ jsPDF }, { autoTable }] = await loadWithRetry(() =>
    Promise.all([import("jspdf"), import("jspdf-autotable")]),
  );
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  doc.setFontSize(13);
  doc.text(title, 10, 12);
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
