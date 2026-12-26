import { toCsv } from "@/lib/csv";
import { loadWithRetry } from "@/lib/load-with-retry";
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

const fileName = (title: string, ending: string) =>
  `${title.replace(/[^\p{L}\p{N}]+/gu, "-")}-${new Date().toISOString().slice(0, 10)}.${ending}`;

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
