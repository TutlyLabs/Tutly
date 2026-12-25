/**
 * The class form of installed apps sends the time on the clock, such as
 * "2026-12-16T18:00", without a zone. That means India time, whatever zone the
 * server runs in.
 */
export function parseIndiaTime(value: string): Date {
  const isClockTime = /T[\d:.]+$/.test(value);
  return new Date(isClockTime ? `${value}+05:30` : value);
}
