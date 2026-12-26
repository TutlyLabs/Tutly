import type { RouterOutputs } from "@/trpc/react";
import { peopleWords } from "@/components/chat/chats";
import { firstName } from "@/lib/first-name";

export type Report = RouterOutputs["messageReports"]["list"]["items"][number];
type Judges = RouterOutputs["messageReports"]["judges"];

export const REPORTED_HREF = "/community/reported";

/** Who reads a report: "Grace Fernandes at the college reads this." */
export function judgeWords({ isCollege, name, others }: Judges) {
  if (!isCollege || !name) return "The people who run Tutly read this.";
  if (others === 0) return `${name} at the college reads this.`;
  const more = others === 1 ? "one more person" : `${others} more people`;
  return `${name} and ${more} at the college read this.`;
}

/** "Meera Joshi", "Meera Joshi and one more", "Meera Joshi and 2 more" */
export function reporterWords(reports: Report["reports"]) {
  const [first] = reports;
  const more = reports.length - 1;
  const name = first?.reporter.name ?? "Somebody";
  if (more <= 0) return name;
  return `${name} and ${more === 1 ? "one" : more} more`;
}

/** "Contract Law, 104 people", or "Between Sana and Vikram" */
export function placeWords({
  isDirect,
  name,
  people,
  between,
}: Report["where"]) {
  if (!isDirect) return `${name}, ${peopleWords(people)}`;
  const names = between.map(firstName).sort();
  return names.length === 2
    ? `Between ${names[0]} and ${names[1]}`
    : "Between two people";
}
