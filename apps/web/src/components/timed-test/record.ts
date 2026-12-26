import type { LogEntry } from "@tutly/utils/papers";

const times = (count: number) =>
  count === 1 ? "Once" : count === 2 ? "Twice" : `${count} times`;

function howLong(seconds: number) {
  if (seconds < 60) return `${seconds} ${seconds === 1 ? "second" : "seconds"}`;
  const minutes = Math.round(seconds / 60);
  return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
}

const sum = (entries: LogEntry[]) =>
  entries.reduce((all, { seconds = 0 }) => all + seconds, 0);

/** What, how often and how long altogether. Nothing noticed: no line. */
export function noticedFacts(entries: readonly LogEntry[]) {
  const of = (...kinds: LogEntry["kind"][]) =>
    entries.filter(({ kind }) => kinds.includes(kind));
  const left = of("left");
  const pastes = of("paste");
  const offline = sum(of("offline"));
  const lines = [
    { name: "Left the window", count: left.length },
    { name: "Left the whole screen", count: of("leftFullScreen").length },
    { name: "Pasted text", count: pastes.filter((e) => !e.isBlocked).length },
    { name: "Tried to paste", count: pastes.filter((e) => e.isBlocked).length },
    { name: "Another device", count: of("otherDevice").length },
  ].flatMap(({ name, count }) =>
    count > 0 ? [{ name, value: times(count) }] : [],
  );
  return offline > 0
    ? [...lines, { name: "No internet", value: howLong(offline) }]
    : lines;
}
