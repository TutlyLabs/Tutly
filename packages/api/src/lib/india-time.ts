/**
 * The class form of installed apps sends the time on the clock, such as
 * "2026-12-16T18:00", without a zone. That means India time, whatever zone the
 * server runs in.
 */
export function parseIndiaTime(value: string): Date {
  const isClockTime = /T[\d:.]+$/.test(value);
  return new Date(isClockTime ? `${value}+05:30` : value);
}

/** A due date without a time, sent as midnight UTC, lasts all day in India. */
export function parseDueDate(value: Date): Date {
  const [day, time] = value.toISOString().split("T");
  return time === "00:00:00.000Z" ? new Date(`${day}T23:59:59+05:30`) : value;
}

/** The time on the clock in India, "17:00". */
export const indiaClock = (at: Date): string =>
  new Date(at.getTime() + 330 * 60_000).toISOString().slice(11, 16);
