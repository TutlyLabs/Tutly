import type { RouterOutputs } from "@/trpc/react";

export type Room = RouterOutputs["papers"]["room"];
export type RoomRow = Room["rows"][number];

const MINUTE = 60_000;

/**
 * Puts what has changed into what is known. Rows that are the same stay the
 * same objects, so they are not drawn again. `null`: ask for everything.
 */
export function mergeRoom(before: Room | null, answer: Room): Room | null {
  if (answer.isComplete) return answer;
  if (!before) return null;
  const changed = new Map(answer.rows.map((row) => [row.username, row]));
  const rows = before.rows.map((row) => {
    const next = changed.get(row.username);
    changed.delete(row.username);
    return next ?? row;
  });
  // Somebody new needs a place in the order, which only the server knows.
  if (changed.size > 0) return null;
  return {
    ...answer,
    isComplete: true,
    rows: answer.rows.length > 0 ? rows : before.rows,
  };
}

const times = (count: number) => (count === 1 ? "once" : `${count} times`);

export function howLong(seconds: number): string {
  if (seconds < 60) return `${seconds} ${seconds === 1 ? "second" : "seconds"}`;
  const minutes = Math.round(seconds / 60);
  return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
}

/** What, how often and how long altogether. Nothing noticed: nothing said. */
export function noticedWords(row: RoomRow): string {
  const { left, leftSeconds, pasted, blocked, offlineSeconds } = row;
  return [
    left > 0 &&
      `Left the window ${times(left)}${leftSeconds > 0 ? `, ${howLong(leftSeconds)}` : ""}`,
    blocked > 0 && `Tried to paste ${times(blocked)}`,
    pasted > 0 && `Pasted ${times(pasted)}`,
    offlineSeconds > 0 && `No internet for ${howLong(offlineSeconds)}`,
  ]
    .filter(Boolean)
    .join(". ");
}

export const minutesLeft = (row: RoomRow, now: number) =>
  row.endsAt && Math.max(0, Math.ceil((row.endsAt.getTime() - now) / MINUTE));

/** The last column, by where somebody stands. */
export function standWords(
  { stand }: RoomRow,
  left: number | null,
  isClosed: boolean,
): string {
  switch (stand) {
    case "writing":
      return `${left} min`;
    case "handedIn":
      return "Handed in";
    default:
      return isClosed
        ? "Was not there"
        : stand === "online"
          ? "Online"
          : "Not started";
  }
}

export type Filter = "all" | RoomRow["stand"];

export function findRows(rows: RoomRow[], filter: Filter, search: string) {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter(({ stand, name, username, rollNumber }) => {
    if (filter !== "all" && stand !== filter) return false;
    const all = `${name} ${username} ${rollNumber}`.toLowerCase();
    return words.every((word) => all.includes(word));
  });
}

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;
