import type { Subject } from "@/lib/focus/task";
import type { Timer } from "@/lib/focus/timer";
import { timeOfDay } from "@/lib/when";

/** "8:36", and "1:05:00" from an hour on. */
export function clockFace(seconds: number): string {
  const two = (value: number) => String(value).padStart(2, "0");
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const rest = two(seconds % 60);
  return hours > 0 ? `${hours}:${two(minutes)}:${rest}` : `${minutes}:${rest}`;
}

/** "DBMS record" of "DBMS record: experiments 6 to 8". */
export const shortName = (title: string) => title.split(/:\s/)[0] ?? title;

export function smallWords({ phase, until, session }: Timer): string {
  if (phase === "PAUSED") return "Paused";
  if (phase === "REST") return "Break";
  if (phase === "READY") return "The break is over";
  return until ? `Until ${timeOfDay(until)}` : shortName(session.title);
}

/** "25 minutes for the DBMS record" would need to know the grammar. */
export const doneWords = ({ session: { lengthSec, title } }: Timer) =>
  `${Math.round(lengthSec / 60)} minutes for ${shortName(title)}`;

export const questionWords = ({ title }: Subject) =>
  `Is “${shortName(title)}” done?`;
